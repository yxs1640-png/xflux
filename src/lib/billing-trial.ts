import "server-only";

import { PlanTier } from "@prisma/client";
import { prisma } from "./db";
import {
  isStarterTrialOfferActive,
  STARTER_TRIAL_DAYS,
} from "./starter-trial-offer";

export { STARTER_TRIAL_DAYS, isStarterTrialOfferActive };

type TrialEligibilityFields = {
  planTier: PlanTier;
  subscriptionStatus: string | null;
  starterTrialUsedAt: Date | null;
  /** Billable API calls used this period */
  quotaUsed: number;
  /** Active monitors — either quota or a monitor counts as product activation */
  monitorCount: number;
};

/** User has used the product enough that a trial is high-intent, not blind signup. */
export function isProductActivated(user: {
  quotaUsed: number;
  monitorCount: number;
}): boolean {
  return user.quotaUsed > 0 || user.monitorCount > 0;
}

/**
 * Free users who can receive the limited-time Starter trial on Checkout.
 * False when the offer is off, trial already used, or product not activated yet.
 */
export function isStarterTrialEligible(user: TrialEligibilityFields): boolean {
  if (!isStarterTrialOfferActive()) return false;
  if (user.starterTrialUsedAt) return false;
  if (user.planTier !== PlanTier.FREE) return false;
  if (user.subscriptionStatus === "trialing" || user.subscriptionStatus === "active") {
    return false;
  }
  if (!isProductActivated(user)) return false;
  return true;
}

export async function markStarterTrialUsed(userId: string): Promise<void> {
  await prisma.user.updateMany({
    where: { id: userId, starterTrialUsedAt: null },
    data: { starterTrialUsedAt: new Date() },
  });
}
