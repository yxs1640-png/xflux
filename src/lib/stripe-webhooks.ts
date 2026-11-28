import "server-only";

import { PlanTier } from "@prisma/client";
import type Stripe from "stripe";
import {
  applyPlanImmediately,
  clearPendingPlanChange,
  isPlanDowngrade,
  isPlanUpgrade,
  maybeApplyPendingPlanChange,
  resetUserToFree,
  scheduleCancelAtPeriodEnd,
  schedulePlanDowngrade,
} from "./billing";
import { planTierFromPriceId } from "./stripe-plans";
import { markStarterTrialUsed } from "./billing-trial";
import {
  claimCardFingerprint,
  markDuplicateCardAbuse,
  resolveSubscriptionCardFingerprint,
} from "./card-fingerprint";
import { AnalyticsEvents } from "./analytics/events";
import { identifyServerUser, trackServerEvent } from "./analytics/server";
import { prisma } from "./db";
import { getStripe } from "./stripe";

function periodEnd(subscription: Stripe.Subscription): Date | null {
  const end = subscription.current_period_end;
  return end ? new Date(end * 1000) : null;
}

function priceIdFromSubscription(subscription: Stripe.Subscription): string | null {
  return subscription.items.data[0]?.price?.id ?? null;
}

function planFromSubscription(subscription: Stripe.Subscription): PlanTier | null {
  const fromPrice = planTierFromPriceId(priceIdFromSubscription(subscription));
  if (fromPrice) return fromPrice;

  const meta = subscription.metadata?.planTier;
  if (meta === "BASIC" || meta === "GROWTH" || meta === "PRO" || meta === "SCALE") return meta;

  return null;
}

function stripeSnapshot(subscription: Stripe.Subscription) {
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer?.id;

  return {
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscription.id,
    stripePriceId: priceIdFromSubscription(subscription),
    subscriptionStatus: subscription.status,
    subscriptionPeriodEnd: periodEnd(subscription),
  };
}

/**
 * Enforce one card fingerprint → one account for active/trialing subs.
 * Cancels the new subscription and bans the duplicate account when conflicted.
 */
async function enforceUniqueCardFingerprint(
  subscription: Stripe.Subscription,
  userId: string
): Promise<"ok" | "blocked" | "skipped"> {
  const status = subscription.status;
  if (status !== "active" && status !== "trialing") return "skipped";

  const card = await resolveSubscriptionCardFingerprint(subscription);
  if (!card) return "skipped";

  const claim = await claimCardFingerprint({ userId, card });
  if (claim.ok) return "ok";

  const stripe = getStripe();
  try {
    await stripe.subscriptions.cancel(subscription.id, {
      invoice_now: false,
      prorate: false,
    });
  } catch (err) {
    console.error("[card-fingerprint] failed to cancel duplicate subscription", {
      subscriptionId: subscription.id,
      userId,
      ownerUserId: claim.ownerUserId,
      err,
    });
  }

  await resetUserToFree(userId, {
    stripeCustomerId: stripeSnapshot(subscription).stripeCustomerId,
    stripeSubscriptionId: null,
    stripePriceId: null,
    subscriptionStatus: "canceled",
    subscriptionPeriodEnd: null,
  });
  await markStarterTrialUsed(userId);
  await markDuplicateCardAbuse(userId);

  await trackServerEvent(userId, AnalyticsEvents.CARD_REUSE_BLOCKED, {
    owner_user_id: claim.ownerUserId,
    subscription_id: subscription.id,
    card_brand: card.brand,
    card_last4: card.last4,
  });

  console.warn("[card-fingerprint] blocked duplicate card binding", {
    userId,
    ownerUserId: claim.ownerUserId,
    subscriptionId: subscription.id,
    brand: card.brand,
    last4: card.last4,
  });

  return "blocked";
}

async function syncSubscription(
  subscription: Stripe.Subscription,
  fallbackUserId?: string
): Promise<"ok" | "blocked" | "skipped"> {
  const userId = subscription.metadata?.userId || fallbackUserId;
  if (!userId) return "skipped";

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { planTier: true, pendingPlanTier: true },
  });
  if (!user) return "skipped";

  const status = subscription.status;
  const snapshot = stripeSnapshot(subscription);
  const periodEndDate = snapshot.subscriptionPeriodEnd;

  if (status === "canceled" || status === "unpaid" || status === "incomplete_expired") {
    await resetUserToFree(userId, {
      ...snapshot,
      subscriptionStatus: status,
    });
    await trackServerEvent(userId, AnalyticsEvents.SUBSCRIPTION_CANCELED, {
      previous_plan_id: user.planTier,
      subscription_status: status,
    });
    return "ok";
  }

  const cardGate = await enforceUniqueCardFingerprint(subscription, userId);
  if (cardGate === "blocked") return "blocked";

  if (subscription.cancel_at_period_end) {
    const activeTier = planFromSubscription(subscription);
    if (activeTier && (status === "active" || status === "trialing")) {
      await scheduleCancelAtPeriodEnd(userId, activeTier, periodEndDate, snapshot);
    } else {
      await schedulePlanDowngrade(userId, PlanTier.FREE, periodEndDate, snapshot);
    }
    await trackServerEvent(userId, AnalyticsEvents.SUBSCRIPTION_UPDATED, {
      plan_id: activeTier ?? user.planTier,
      pending_plan_id: PlanTier.FREE,
      subscription_status: status,
      via: "stripe_webhook_cancel_scheduled",
    });
    return "ok";
  }

  if (user.pendingPlanTier === PlanTier.FREE) {
    await clearPendingPlanChange(userId);
  }

  const newPlanTier = planFromSubscription(subscription);
  if (!newPlanTier) {
    await prisma.user.update({
      where: { id: userId },
      data: snapshot,
    });
    await maybeApplyPendingPlanChange(userId);
    return "ok";
  }

  if (isPlanDowngrade(user.planTier, newPlanTier)) {
    await schedulePlanDowngrade(userId, newPlanTier, periodEndDate, snapshot);
    await trackServerEvent(userId, AnalyticsEvents.SUBSCRIPTION_UPDATED, {
      plan_id: user.planTier,
      pending_plan_id: newPlanTier,
      subscription_status: status,
      via: "stripe_webhook_downgrade_scheduled",
    });
    return "ok";
  }

  if (isPlanUpgrade(user.planTier, newPlanTier)) {
    await applyPlanImmediately(userId, newPlanTier, snapshot);
    if (status === "active" || status === "trialing") {
      await markStarterTrialUsed(userId);
    }
    await identifyServerUser(userId, { plan_tier: newPlanTier });
    await trackServerEvent(userId, AnalyticsEvents.SUBSCRIPTION_UPDATED, {
      plan_id: newPlanTier,
      subscription_status: status,
      via: "stripe_webhook",
      starter_trial: status === "trialing",
    });
    return "ok";
  }

  await prisma.user.update({
    where: { id: userId },
    data: snapshot,
  });
  if (status === "active" || status === "trialing") {
    await markStarterTrialUsed(userId);
  }
  await maybeApplyPendingPlanChange(userId);
  await trackServerEvent(userId, AnalyticsEvents.SUBSCRIPTION_UPDATED, {
    plan_id: newPlanTier,
    subscription_status: status,
    via: "stripe_webhook",
  });
  return "ok";
}

export { syncSubscription };

export async function syncUserBillingFromStripe(
  userId: string,
  checkoutSessionId?: string | null
): Promise<{
  synced: boolean;
  planTier?: PlanTier;
  subscriptionStatus?: string | null;
  transactionId?: string;
  reason?: string;
}> {
  const stripe = getStripe();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { stripeCustomerId: true, planTier: true },
  });
  if (!user) return { synced: false, reason: "user_not_found" };

  async function applySubscription(subscription: Stripe.Subscription) {
    const meta = { ...subscription.metadata, userId };
    subscription.metadata = meta;
    const syncResult = await syncSubscription(subscription, userId);
    const updated = await prisma.user.findUnique({
      where: { id: userId },
      select: { planTier: true, subscriptionStatus: true },
    });
    if (syncResult === "blocked") {
      return {
        synced: false,
        planTier: updated?.planTier,
        subscriptionStatus: updated?.subscriptionStatus,
        transactionId: subscription.id,
        reason: "card_reuse_blocked",
      };
    }
    return {
      synced: true,
      planTier: updated?.planTier,
      subscriptionStatus: updated?.subscriptionStatus,
      transactionId: subscription.id,
    };
  }

  const expandPm = ["default_payment_method"] as const;

  if (checkoutSessionId) {
    const session = await stripe.checkout.sessions.retrieve(checkoutSessionId);
    const sessionCustomer =
      typeof session.customer === "string" ? session.customer : session.customer?.id;

    if (sessionCustomer && sessionCustomer !== user.stripeCustomerId) {
      await prisma.user.update({
        where: { id: userId },
        data: { stripeCustomerId: sessionCustomer },
      });
    }

    // Trials complete Checkout with payment_status "no_payment_required" until first charge.
    const checkoutPaid =
      session.payment_status === "paid" || session.payment_status === "no_payment_required";

    if (session.mode === "subscription" && checkoutPaid) {
      const subscriptionId =
        typeof session.subscription === "string"
          ? session.subscription
          : session.subscription?.id;

      if (subscriptionId) {
        const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
          expand: [...expandPm],
        });
        if (session.metadata?.planTier) {
          subscription.metadata = {
            ...subscription.metadata,
            userId,
            planTier: session.metadata.planTier,
          };
        }
        const result = await applySubscription(subscription);
        return {
          ...result,
          transactionId: checkoutSessionId ?? result.transactionId,
        };
      }
    }
  }

  const customerId = user.stripeCustomerId;
  if (!customerId) return { synced: false, reason: "no_stripe_customer" };

  const subs = await stripe.subscriptions.list({
    customer: customerId,
    status: "all",
    limit: 10,
    expand: ["data.default_payment_method"],
  });

  const active = subs.data.find((s) => s.status === "active" || s.status === "trialing");
  if (active) {
    return applySubscription(active);
  }

  return { synced: false, reason: "no_active_subscription" };
}

export async function handleStripeWebhookEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode !== "subscription") break;

      const userId = session.metadata?.userId;
      const subscriptionId =
        typeof session.subscription === "string"
          ? session.subscription
          : session.subscription?.id;

      if (!userId || !subscriptionId) break;

      const stripe = getStripe();
      const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
        expand: ["default_payment_method"],
      });
      subscription.metadata.userId = userId;
      if (session.metadata?.planTier) {
        subscription.metadata.planTier = session.metadata.planTier;
      }
      await syncSubscription(subscription, userId);
      await trackServerEvent(userId, AnalyticsEvents.CHECKOUT_COMPLETED, {
        plan_id: session.metadata?.planTier,
        checkout_session_id: session.id,
      });
      break;
    }

    case "customer.subscription.updated":
    case "customer.subscription.created": {
      const subscription = event.data.object as Stripe.Subscription;
      await syncSubscription(subscription);
      break;
    }

    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      const userId = subscription.metadata?.userId;
      if (userId) {
        const existing = await prisma.user.findUnique({
          where: { id: userId },
          select: { planTier: true },
        });

        await resetUserToFree(userId);

        await trackServerEvent(userId, AnalyticsEvents.SUBSCRIPTION_CANCELED, {
          previous_plan_id: existing?.planTier,
          via: "subscription_deleted",
        });
      }
      break;
    }

    default:
      break;
  }
}
