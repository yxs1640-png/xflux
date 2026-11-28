import "server-only";

import type Stripe from "stripe";
import { prisma } from "./db";
import { getStripe } from "./stripe";
import { isBannedUserDetail } from "./abuse-guard";

export type CardFingerprintInfo = {
  fingerprint: string;
  brand: string | null;
  last4: string | null;
  paymentMethodId: string;
  customerId: string | null;
};

function customerIdOf(subscription: Stripe.Subscription): string | null {
  return typeof subscription.customer === "string"
    ? subscription.customer
    : subscription.customer?.id ?? null;
}

/** Resolve card fingerprint from a subscription's default (or first) payment method. */
export async function resolveSubscriptionCardFingerprint(
  subscription: Stripe.Subscription
): Promise<CardFingerprintInfo | null> {
  const stripe = getStripe();
  const customerId = customerIdOf(subscription);

  let pm: Stripe.PaymentMethod | null = null;
  const raw = subscription.default_payment_method;

  if (raw && typeof raw === "object" && "card" in raw) {
    pm = raw as Stripe.PaymentMethod;
  } else if (typeof raw === "string") {
    pm = await stripe.paymentMethods.retrieve(raw);
  }

  if (!pm && customerId) {
    const listed = await stripe.paymentMethods.list({
      customer: customerId,
      type: "card",
      limit: 3,
    });
    pm = listed.data[0] ?? null;
  }

  const fingerprint = pm?.card?.fingerprint;
  if (!pm || !fingerprint) return null;

  return {
    fingerprint,
    brand: pm.card?.brand ?? null,
    last4: pm.card?.last4 ?? null,
    paymentMethodId: pm.id,
    customerId,
  };
}

export type ClaimCardResult =
  | { ok: true; created: boolean }
  | { ok: false; ownerUserId: string };

/**
 * First account to bind a fingerprint owns it permanently (anti multi-account trial).
 * Same user rebinding / renewing is allowed.
 */
export async function claimCardFingerprint(opts: {
  userId: string;
  card: CardFingerprintInfo;
}): Promise<ClaimCardResult> {
  const { userId, card } = opts;
  const existing = await prisma.cardFingerprint.findUnique({
    where: { fingerprint: card.fingerprint },
    select: { userId: true },
  });

  if (!existing) {
    try {
      await prisma.cardFingerprint.create({
        data: {
          fingerprint: card.fingerprint,
          userId,
          stripeCustomerId: card.customerId,
          stripePaymentMethodId: card.paymentMethodId,
          brand: card.brand,
          last4: card.last4,
        },
      });
      return { ok: true, created: true };
    } catch {
      const raced = await prisma.cardFingerprint.findUnique({
        where: { fingerprint: card.fingerprint },
        select: { userId: true },
      });
      if (raced?.userId === userId) {
        return { ok: true, created: false };
      }
      return { ok: false, ownerUserId: raced?.userId ?? "unknown" };
    }
  }

  if (existing.userId === userId) {
    await prisma.cardFingerprint.update({
      where: { fingerprint: card.fingerprint },
      data: {
        stripeCustomerId: card.customerId,
        stripePaymentMethodId: card.paymentMethodId,
        brand: card.brand,
        last4: card.last4,
      },
    });
    return { ok: true, created: false };
  }

  return { ok: false, ownerUserId: existing.userId };
}

/** Tag duplicate-card accounts for API ban (same BANNED_ prefix as abuse-guard). */
export async function markDuplicateCardAbuse(userId: string): Promise<void> {
  const day = new Date().toISOString().slice(0, 10);
  const tag = `BANNED_CARD_REUSE_${day}`;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { signupSourceDetail: true },
  });
  if (!user) return;
  if (isBannedUserDetail(user.signupSourceDetail)) return;

  await prisma.user.update({
    where: { id: userId },
    data: { signupSourceDetail: tag },
  });
}
