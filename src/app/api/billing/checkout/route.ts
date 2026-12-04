import { PlanTier } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import type Stripe from "stripe";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  applyPlanImmediately,
  isActiveSubscriptionStatus,
  isPlanDowngrade,
  schedulePlanDowngrade,
} from "@/lib/billing";
import { isBillingCheckoutEnabled } from "@/lib/billing-config";
import { getAppBaseUrl, getStripe, isStripeConfigured } from "@/lib/stripe";
import {
  getStripePriceId,
  isPaidPlanTier,
  type PaidPlanTier,
} from "@/lib/stripe-plans";
import { PLAN_LIMITS } from "@/lib/quota";
import { AnalyticsEvents } from "@/lib/analytics/events";
import { trackServerEvent } from "@/lib/analytics/server";
import {
  isStarterTrialEligible,
  STARTER_TRIAL_DAYS,
} from "@/lib/billing-trial";

function checkoutErrorMessage(err: unknown): string {
  if (err && typeof err === "object" && "type" in err && (err as { type?: string }).type?.startsWith("Stripe")) {
    const stripeErr = err as { message?: string };
    return stripeErr.message || "Stripe checkout failed";
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "Checkout failed";
}

function subscriptionPeriodEnd(subscription: Stripe.Subscription): Date | null {
  const end = subscription.current_period_end;
  return end ? new Date(end * 1000) : null;
}

function isStripeResourceMissing(err: unknown): boolean {
  return (
    err instanceof Error &&
    "code" in err &&
    (err as { code?: string }).code === "resource_missing"
  );
}

type CheckoutUser = {
  id: string;
  email: string;
  name: string | null;
  planTier: PlanTier;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  subscriptionStatus: string | null;
};

async function ensureStripeCustomer(stripe: Stripe, user: CheckoutUser): Promise<string> {
  if (user.stripeCustomerId) {
    try {
      const existing = await stripe.customers.retrieve(user.stripeCustomerId);
      if (!("deleted" in existing && existing.deleted)) {
        return user.stripeCustomerId;
      }
    } catch (err) {
      if (!isStripeResourceMissing(err)) throw err;
    }
  }

  const customer = await stripe.customers.create({
    email: user.email,
    name: user.name ?? undefined,
    metadata: { userId: user.id },
  });
  await prisma.user.update({
    where: { id: user.id },
    data: { stripeCustomerId: customer.id },
  });
  return customer.id;
}

/** Reconcile DB with Stripe — stale or missing subscription rows block new Checkout. */
async function findActiveStripeSubscription(
  stripe: Stripe,
  user: CheckoutUser
): Promise<Stripe.Subscription | null> {
  async function clearStaleSubscription(status: string | null = null) {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        stripeSubscriptionId: null,
        stripePriceId: null,
        subscriptionStatus: status,
      },
    });
  }

  if (user.stripeSubscriptionId) {
    try {
      const sub = await stripe.subscriptions.retrieve(user.stripeSubscriptionId);
      if (isActiveSubscriptionStatus(sub.status)) return sub;
      await clearStaleSubscription(sub.status);
    } catch (err) {
      if (isStripeResourceMissing(err)) {
        await clearStaleSubscription("canceled");
      } else {
        throw err;
      }
    }
  }

  if (!user.stripeCustomerId) return null;

  const { data } = await stripe.subscriptions.list({
    customer: user.stripeCustomerId,
    status: "all",
    limit: 10,
  });
  const active = data.find((s) => isActiveSubscriptionStatus(s.status));
  if (!active) return null;

  await prisma.user.update({
    where: { id: user.id },
    data: {
      stripeSubscriptionId: active.id,
      subscriptionStatus: active.status,
      stripePriceId: active.items.data[0]?.price?.id ?? null,
    },
  });
  return active;
}

async function applyExistingSubscriptionChange(
  stripe: Stripe,
  user: CheckoutUser,
  customerId: string,
  subscription: Stripe.Subscription,
  planId: PaidPlanTier,
  priceId: string
) {
  const itemId = subscription.items.data[0]?.id;
  if (!itemId) {
    return NextResponse.json({ error: "Subscription item not found" }, { status: 500 });
  }

  const currentPlan = user.planTier as PlanTier;
  const targetPlan = planId as PlanTier;
  const isDowngrade = isPlanDowngrade(currentPlan, targetPlan);

  const updated = await stripe.subscriptions.update(subscription.id, {
    items: [{ id: itemId, price: priceId }],
    proration_behavior: isDowngrade ? "none" : "create_prorations",
    metadata: { userId: user.id, planTier: planId },
  });

  const periodEnd = subscriptionPeriodEnd(updated);
  const stripeFields = {
    stripeCustomerId: customerId,
    stripeSubscriptionId: updated.id,
    stripePriceId: priceId,
    subscriptionStatus: updated.status,
    subscriptionPeriodEnd: periodEnd,
  };

  if (isDowngrade) {
    await schedulePlanDowngrade(user.id, targetPlan, periodEnd, stripeFields);

    await trackServerEvent(user.id, AnalyticsEvents.SUBSCRIPTION_UPDATED, {
      plan_id: currentPlan,
      pending_plan_id: targetPlan,
      subscription_status: updated.status,
      via: "checkout_downgrade_scheduled",
    });

    return NextResponse.json({
      success: true,
      scheduled: true,
      currentPlanTier: currentPlan,
      pendingPlanTier: targetPlan,
      planChangeEffectiveAt: periodEnd?.toISOString() ?? null,
    });
  }

  await applyPlanImmediately(user.id, targetPlan, stripeFields);

  await trackServerEvent(user.id, AnalyticsEvents.SUBSCRIPTION_UPDATED, {
    plan_id: planId,
    subscription_status: updated.status,
    via: "checkout_existing_subscription",
  });

  return NextResponse.json({
    success: true,
    updated: true,
    planTier: planId,
    quotaLimit: PLAN_LIMITS[planId],
    stripeSubscriptionId: updated.id,
  });
}

const schema = z.object({
  planId: z.enum(["BASIC", "GROWTH", "PRO", "SCALE"]),
});

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isBillingCheckoutEnabled()) {
    return NextResponse.json(
      {
        error:
          "Paid plans are coming soon. The Free tier is fully available — contact support for early access.",
      },
      { status: 503 }
    );
  }

  if (!isStripeConfigured()) {
    return NextResponse.json(
      { error: "Stripe is not configured on this server" },
      { status: 503 }
    );
  }

  try {
    const { planId } = schema.parse(await request.json());
    if (!isPaidPlanTier(planId)) {
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }

    const priceId = getStripePriceId(planId as PaidPlanTier);
    if (!priceId) {
      return NextResponse.json(
        { error: `Stripe price is not configured for ${planId}` },
        { status: 503 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      include: { monitorTasks: { where: { isActive: true }, select: { id: true } } },
    });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const stripe = getStripe();
    const baseUrl = getAppBaseUrl();

    const checkoutUser: CheckoutUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      planTier: user.planTier,
      stripeCustomerId: user.stripeCustomerId,
      stripeSubscriptionId: user.stripeSubscriptionId,
      subscriptionStatus: user.subscriptionStatus,
    };

    const customerId = await ensureStripeCustomer(stripe, checkoutUser);

    const activeSubscription = await findActiveStripeSubscription(stripe, {
      ...checkoutUser,
      stripeCustomerId: customerId,
    });

    if (activeSubscription) {
      return applyExistingSubscriptionChange(
        stripe,
        checkoutUser,
        customerId,
        activeSubscription,
        planId as PaidPlanTier,
        priceId
      );
    }

    const offerStarterTrial =
      planId === "BASIC" &&
      isStarterTrialEligible({
        planTier: user.planTier,
        subscriptionStatus: user.subscriptionStatus,
        starterTrialUsedAt: user.starterTrialUsedAt,
        quotaUsed: user.quotaUsed,
        monitorCount: user.monitorTasks.length,
      });

    if (
      planId === "BASIC" &&
      !offerStarterTrial &&
      !user.starterTrialUsedAt &&
      user.planTier === "FREE" &&
      user.quotaUsed <= 0 &&
      user.monitorTasks.length === 0
    ) {
      return NextResponse.json(
        {
          error:
            "Try the product first — create a monitor or run a test API call, then start the Starter trial.",
          code: "ACTIVATION_REQUIRED",
        },
        { status: 400 }
      );
    }

    const checkout = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${baseUrl}/dashboard/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/dashboard/billing?checkout=canceled`,
      ...(offerStarterTrial
        ? {
            payment_method_collection: "always" as const,
            subscription_data: {
              trial_period_days: STARTER_TRIAL_DAYS,
              metadata: { userId: user.id, planTier: planId, starter_trial: "1" },
            },
          }
        : {
            subscription_data: {
              metadata: { userId: user.id, planTier: planId },
            },
          }),
      metadata: {
        userId: user.id,
        planTier: planId,
        ...(offerStarterTrial ? { starter_trial: "1" } : {}),
      },
    });

    if (!checkout.url) {
      return NextResponse.json({ error: "Failed to create checkout session" }, { status: 500 });
    }

    await trackServerEvent(user.id, AnalyticsEvents.CHECKOUT_STARTED, {
      plan_id: planId,
      checkout_session_id: checkout.id,
      starter_trial: offerStarterTrial,
    });

    return NextResponse.json({ url: checkout.url });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }
    console.error("[billing/checkout]", err);
    return NextResponse.json({ error: checkoutErrorMessage(err) }, { status: 500 });
  }
}
