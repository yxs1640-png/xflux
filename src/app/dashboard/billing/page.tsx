import { Suspense } from "react";
import { PLANS, getPlanDisplayName } from "@/lib/constants";
import { PlanSelector } from "@/components/billing/plan-selector";
import { BillingStatusBanner } from "@/components/billing/billing-status-banner";
import { ManageBillingButton } from "@/components/billing/manage-billing-button";
import { Badge } from "@/components/ui/badge";
import { getEffectiveApiQuotaLimit } from "@/lib/quota";
import { isActiveSubscriptionStatus } from "@/lib/billing";
import {
  getBillingPeriodDisplay,
  getSubscriptionBadgeDisplay,
  isCancelAtPeriodEnd,
} from "@/lib/billing-display";
import { BillingComingSoonBanner } from "@/components/billing/billing-coming-soon-banner";
import { BillingActivationHint } from "@/components/billing/billing-activation-hint";
import { PlanChangeBannerSlot } from "@/components/billing/plan-change-banner-slot";
import { isBillingCheckoutEnabled, isPaidBillingAvailable } from "@/lib/billing-config";
import { isStripeConfigured } from "@/lib/stripe";
import { formatNumber, formatDateOnly } from "@/lib/utils";
import { getDashboardUserRecord } from "@/lib/dashboard-session";
import { isStarterTrialEligible } from "@/lib/billing-trial";
import { STARTER_TRIAL_DAYS } from "@/lib/starter-trial-offer";

export default async function BillingPage() {
  const user = await getDashboardUserRecord();

  if (!user) return null;

  const limit = getEffectiveApiQuotaLimit(user);
  const checkoutEnabled = isBillingCheckoutEnabled();
  const stripeEnabled = isPaidBillingAvailable();
  const hasActiveSubscription = isActiveSubscriptionStatus(user.subscriptionStatus);
  const cancelScheduled = isCancelAtPeriodEnd(user);
  const subscriptionBadge = getSubscriptionBadgeDisplay(user);
  const billingPeriod = getBillingPeriodDisplay(user);
  const monitorCount = user.monitorTasks.length;
  const starterTrialEligible = isStarterTrialEligible({
    planTier: user.planTier,
    subscriptionStatus: user.subscriptionStatus,
    starterTrialUsedAt: user.starterTrialUsedAt,
    quotaUsed: user.quotaUsed,
    monitorCount,
  });
  const needsActivationForTrial =
    user.planTier === "FREE" &&
    !user.starterTrialUsedAt &&
    user.quotaUsed <= 0 &&
    monitorCount === 0 &&
    stripeEnabled;

  return (
    <div>
      <Suspense fallback={null}>
        <BillingStatusBanner />
      </Suspense>

      <PlanChangeBannerSlot />

      {!checkoutEnabled && <BillingComingSoonBanner />}

      <BillingActivationHint quotaUsed={user.quotaUsed} monitorCount={monitorCount} />

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Billing & Plans</h1>
        <p className="text-zinc-400">
          Free gets you started. Starter is for live Discord/Slack alerts, more accounts, and faster
          checks.
        </p>
      </div>

      {needsActivationForTrial && (
        <div className="mb-6 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-50/90">
          <p className="font-medium text-white">Activate before the Starter trial</p>
          <p className="mt-0.5">
            Create a monitor or run a free API test first — then you can start the{" "}
            {STARTER_TRIAL_DAYS}-day trial. Keeps trials for people who actually try the product.
          </p>
          <a href="/dashboard" className="mt-2 inline-block text-sky-400 hover:text-sky-300">
            Go to Getting started →
          </a>
        </div>
      )}

      {starterTrialEligible && stripeEnabled && (
        <div className="mb-6 rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm text-sky-100">
          <p className="font-medium text-white">Limited-time: {STARTER_TRIAL_DAYS}-day free Starter trial</p>
          <p className="mt-0.5 text-sky-100/90">
            Unlock live Discord/Slack delivery and up to 3 monitors. Card required; you won&apos;t be
            charged until the trial ends — cancel anytime. One trial per account.
          </p>
        </div>
      )}

      <div className="mb-8 flex flex-wrap items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-900/30 px-6 py-4">
        <div>
          <p className="text-sm text-zinc-500">Current plan</p>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-lg font-semibold text-white">
              {getPlanDisplayName(user.planTier)}
            </span>
            <Badge variant={subscriptionBadge.variant}>{subscriptionBadge.text}</Badge>
          </div>
          {cancelScheduled && billingPeriod && (
            <p className="mt-1 text-xs text-amber-400/90">
              Canceled — paid access continues until {formatDateOnly(billingPeriod.date)}.
            </p>
          )}
        </div>
        <div className="h-8 w-px bg-zinc-800 hidden sm:block" />
        <div>
          <p className="text-sm text-zinc-500">Monthly quota</p>
          <p className="text-lg font-semibold text-white mt-1">
            {formatNumber(user.quotaUsed)} / {formatNumber(limit)} used
          </p>
        </div>
        {billingPeriod && (
          <>
            <div className="h-8 w-px bg-zinc-800 hidden sm:block" />
            <div>
              <p className="text-sm text-zinc-500">{billingPeriod.label}</p>
              <p className="text-lg font-semibold text-white mt-1">
                {formatDateOnly(billingPeriod.date)}
              </p>
            </div>
          </>
        )}
        {user.stripeCustomerId && (stripeEnabled || hasActiveSubscription) && (
          <div className="ml-auto">
            <ManageBillingButton />
          </div>
        )}
      </div>

      <PlanSelector
        plans={PLANS}
        currentPlanId={user.planTier}
        checkoutEnabled={checkoutEnabled}
        stripeEnabled={stripeEnabled}
        stripeConfigured={isStripeConfigured()}
        hasActiveSubscription={hasActiveSubscription}
        cancelScheduled={cancelScheduled}
        starterTrialEligible={starterTrialEligible}
      />
    </div>
  );
}
