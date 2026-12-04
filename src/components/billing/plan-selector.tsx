"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnalyticsEvents } from "@/lib/analytics/events";
import { trackClientEvent } from "@/lib/analytics/client";
import { fireGoogleAdsPurchaseConversion } from "@/components/analytics/google-ads-conversion";
import { getPlanPurchaseValueUsd } from "@/lib/google-ads-config";
import { PAID_PLAN_COMING_SOON_LABEL } from "@/lib/constants";
import { STARTER_PLAN_CTA, STARTER_TRIAL_CTA } from "@/lib/starter-trial-offer";

interface Plan {
  id: string;
  name: string;
  price: number;
  quota: string;
  monitors: number;
  features: readonly string[];
  cta: string;
  highlighted: boolean;
}

interface PlanSelectorProps {
  plans: readonly Plan[];
  currentPlanId: string;
  checkoutEnabled: boolean;
  stripeEnabled: boolean;
  stripeConfigured: boolean;
  hasActiveSubscription: boolean;
  cancelScheduled?: boolean;
  /** Free users who have never used a Starter trial / paid sub */
  starterTrialEligible?: boolean;
}

export function PlanSelector({
  plans,
  currentPlanId,
  checkoutEnabled,
  stripeEnabled,
  stripeConfigured,
  hasActiveSubscription,
  cancelScheduled = false,
  starterTrialEligible = false,
}: PlanSelectorProps) {
  const router = useRouter();
  const { data: session } = useSession();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const planOrder = ["FREE", "BASIC", "GROWTH", "PRO", "SCALE", "ENTERPRISE"];
  const currentIndex = planOrder.indexOf(currentPlanId);

  async function openPortal() {
    setLoadingPlan("portal");
    setMessage(null);
    const res = await fetch("/api/billing/portal", { method: "POST" });
    const data = await res.json();
    setLoadingPlan(null);

    if (!res.ok || !data.url) {
      setMessage({ type: "error", text: data.error || "Failed to open billing portal" });
      return;
    }

    window.location.href = data.url;
  }

  async function mockUpgrade(planId: string, planName: string) {
    const res = await fetch("/api/subscription/upgrade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planId }),
    });
    const data = await res.json();

    if (!res.ok) {
      setMessage({ type: "error", text: data.error || "Upgrade failed" });
      return;
    }

    setMessage({ type: "success", text: `Successfully switched to ${planName} plan.` });
    router.refresh();
  }

  async function startCheckout(planId: string) {
    const res = await fetch("/api/billing/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planId }),
    });
    const data = await res.json();

    if (!res.ok) {
      if (data.code === "ACTIVATION_REQUIRED") {
        setMessage({
          type: "error",
          text:
            data.error ||
            "Create a monitor or run a test API call first, then start the Starter trial.",
        });
        return;
      }
      setMessage({ type: "error", text: data.error || "Checkout failed" });
      return;
    }

    if (data.scheduled) {
      const effective = data.planChangeEffectiveAt
        ? new Date(data.planChangeEffectiveAt).toLocaleDateString()
        : "the end of your billing period";
      setMessage({
        type: "success",
        text: `Downgrade scheduled. You keep your current plan until ${effective}. Monitor limits will adjust then.`,
      });
      router.refresh();
      return;
    }

    if (data.updated) {
      fireGoogleAdsPurchaseConversion({
        planTier: data.planTier ?? planId,
        transactionId: data.stripeSubscriptionId ?? `upgrade_${planId}_${Date.now()}`,
        valueUsd: getPlanPurchaseValueUsd(data.planTier ?? planId),
        email: session?.user?.email,
      });
      setMessage({ type: "success", text: "Plan updated successfully." });
      router.refresh();
      return;
    }

    if (data.url) {
      window.location.href = data.url;
      return;
    }

    setMessage({ type: "error", text: "Checkout failed" });
  }

  async function handleSelect(plan: Plan) {
    if (plan.id === currentPlanId) return;

    const action =
      plan.id === "FREE" && hasActiveSubscription
        ? "cancel_via_portal"
        : planOrder.indexOf(plan.id) < currentIndex
          ? "downgrade"
          : "upgrade";

    trackClientEvent(AnalyticsEvents.PLAN_SELECTED, {
      plan_id: plan.id,
      plan_name: plan.name,
      action,
      current_plan_id: currentPlanId,
    });

    setLoadingPlan(plan.id);
    setMessage(null);

    try {
      if (plan.id === "FREE") {
        if (hasActiveSubscription && stripeEnabled) {
          await openPortal();
          return;
        }
        await mockUpgrade(plan.id, plan.name);
        return;
      }

      if (stripeConfigured) {
        if (!checkoutEnabled || !stripeEnabled) {
          setMessage({
            type: "error",
            text: "Paid plans are coming soon. The Free tier is fully available.",
          });
          return;
        }
        await startCheckout(plan.id);
      } else {
        await mockUpgrade(plan.id, plan.name);
      }
    } finally {
      setLoadingPlan(null);
    }
  }

  function isPaidPlan(plan: Plan) {
    return plan.id !== "FREE";
  }

  function isPaidPlanLocked(plan: Plan) {
    return isPaidPlan(plan) && (!checkoutEnabled || (stripeConfigured && !stripeEnabled));
  }

  function getButtonLabel(plan: Plan, index: number) {
    if (plan.id === currentPlanId) {
      if (cancelScheduled && hasActiveSubscription && stripeEnabled) {
        return "Reactivate via portal";
      }
      return "Current Plan";
    }
    if (isPaidPlanLocked(plan)) return PAID_PLAN_COMING_SOON_LABEL;
    if (plan.id === "FREE" && hasActiveSubscription && stripeEnabled) {
      return cancelScheduled ? "Downgrade scheduled" : "Cancel via portal";
    }
    if (index < currentIndex) return `Switch to ${plan.name}`;
    if (stripeEnabled && plan.id === "BASIC") {
      return starterTrialEligible ? STARTER_TRIAL_CTA : STARTER_PLAN_CTA;
    }
    return stripeEnabled ? plan.cta : `Switch to ${plan.name}`;
  }

  function handlePlanButton(plan: Plan, index: number) {
    if (plan.id === currentPlanId && cancelScheduled && hasActiveSubscription && stripeEnabled) {
      void openPortal();
      return;
    }
    void handleSelect(plan);
  }

  function isPlanButtonDisabled(plan: Plan) {
    if (loadingPlan !== null || isPaidPlanLocked(plan)) return true;
    if (plan.id === currentPlanId) {
      return cancelScheduled ? false : true;
    }
    if (cancelScheduled && plan.id === "FREE") return true;
    return false;
  }

  return (
    <div>
      {message && (
        <div
          className={cn(
            "mb-6 rounded-lg border px-4 py-3 text-sm",
            message.type === "success"
              ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
              : "border-red-500/20 bg-red-500/10 text-red-400"
          )}
        >
          {message.text}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {plans.map((plan, index) => {
          const isCurrent = plan.id === currentPlanId;
          return (
            <div
              key={plan.id}
              className={cn(
                "rounded-xl border bg-zinc-900/50 p-6 flex flex-col",
                isCurrent && "border-sky-500/50 ring-1 ring-sky-500/20",
                plan.highlighted && !isCurrent && "border-sky-500/30"
              )}
            >
              <div className="mb-4">
                <div className="flex items-center gap-2 mb-2">
                  <h3 className="text-lg font-semibold text-white">{plan.name}</h3>
                  {isCurrent && <Badge variant="sky">Current</Badge>}
                </div>
                <p className="text-3xl font-bold text-white">
                  ${plan.price}
                  {plan.price > 0 && (
                    <span className="text-sm font-normal text-zinc-500">/mo</span>
                  )}
                </p>
                <p className="mt-2 text-sm text-zinc-400">
                  {plan.quota} calls/mo · {plan.monitors} monitors
                </p>
              </div>

              <ul className="space-y-2 mb-6 flex-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-zinc-300">
                    <Check className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>

              <Button
                variant={
                  isCurrent && cancelScheduled
                    ? "outline"
                    : isCurrent
                      ? "secondary"
                      : plan.highlighted
                        ? "primary"
                        : "outline"
                }
                className="w-full"
                disabled={isPlanButtonDisabled(plan)}
                onClick={() => handlePlanButton(plan, index)}
              >
                {loadingPlan === plan.id ||
                (loadingPlan === "portal" &&
                  (plan.id === "FREE" || (plan.id === currentPlanId && cancelScheduled))) ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  getButtonLabel(plan, index)
                )}
              </Button>
            </div>
          );
        })}
      </div>

      <p className="mt-6 text-sm text-zinc-500">
        {!checkoutEnabled
          ? "Paid plans are coming soon. The Free tier is fully available during early access."
          : cancelScheduled && stripeEnabled
            ? "Your subscription is canceled but paid access continues until the date shown above. Use Reactivate via portal or Manage billing to keep your plan."
            : stripeEnabled
              ? "Paid plans are billed monthly through Stripe. Use Manage billing to update payment method or cancel."
              : "Stripe is not configured — plan changes apply immediately for local testing only."}
      </p>
    </div>
  );
}
