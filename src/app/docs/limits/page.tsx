import Link from "next/link";
import { PlanTier } from "@prisma/client";
import { pageMetadata } from "@/lib/seo";
import { DocHeading } from "@/components/docs/doc-blocks";
import { PLANS } from "@/lib/constants";
import {
  PLAN_MONITOR_LIMITS,
  PLAN_MONITOR_MIN_INTERVAL,
} from "@/lib/quota";
import {
  PLAN_RATE_LIMITS_PER_MINUTE,
  STARTER_TRIAL_DAILY_SOFT_CAP,
  STARTER_TRIAL_RATE_LIMIT_PER_MINUTE,
} from "@/lib/rate-limit";
import {
  isStarterTrialOfferActive,
  STARTER_TRIAL_DAYS,
} from "@/lib/starter-trial-offer";

const RATE_LIMIT_PLAN_ORDER: PlanTier[] = [
  "FREE",
  "BASIC",
  "GROWTH",
  "PRO",
  "SCALE",
  "ENTERPRISE",
];

export const metadata = pageMetadata({
  title: "Plans & Limits",
  description:
    "XFlux plan tiers, API quotas, monitor limits, polling intervals, and webhook access by subscription level.",
  path: "/docs/limits",
});

export default function LimitsDocsPage() {
  return (
    <>
      <h1 className="text-4xl font-bold text-white mb-4">Plans & Limits</h1>
      <p className="text-zinc-400 mb-8">
        XFlux uses monthly subscriptions. API calls and monitors are metered separately.
        {isStarterTrialOfferActive() ? (
          <>
            {" "}
            <strong className="text-white">Limited-time:</strong> new Free accounts can start a{" "}
            <strong className="text-white">{STARTER_TRIAL_DAYS}-day free Starter trial</strong>{" "}
            (card required; one trial per account). This offer may end; then Starter bills at $19/mo
            from day one.
          </>
        ) : null}
      </p>

      <DocHeading id="plans">Subscription plans</DocHeading>
      <div className="overflow-x-auto rounded-lg border border-zinc-800 mb-8">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-left text-zinc-500">
              <th className="p-3">Plan</th>
              <th className="p-3">Price</th>
              <th className="p-3">API / month</th>
              <th className="p-3">Monitors</th>
              <th className="p-3">Webhooks</th>
            </tr>
          </thead>
          <tbody className="text-zinc-300">
            {PLANS.map((p) => (
              <tr key={p.id} className="border-b border-zinc-800/50">
                <td className="p-3 font-medium">{p.name}</td>
                <td className="p-3">${p.price}{p.price > 0 ? "/mo" : ""}</td>
                <td className="p-3">{p.quota}</td>
                <td className="p-3">{p.monitors}</td>
                <td className="p-3">{p.id === "FREE" ? "No" : "Yes"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <DocHeading id="api-quota">API quota</DocHeading>
      <ul className="list-disc list-inside space-y-2 text-zinc-400 text-sm">
        <li>Resets monthly from your account quota reset date</li>
        <li>Exceeded quota returns HTTP 429 with code <code className="text-zinc-300">QUOTA_EXCEEDED</code></li>
        <li>View usage in Dashboard → Usage</li>
      </ul>

      <DocHeading id="rate-limits">Rate limits</DocHeading>
      <p className="text-zinc-400 text-sm mb-4">
        Each plan also has a per-minute request cap (fixed 60-second window). Exceeding it
        returns HTTP 429 with code{" "}
        <code className="text-zinc-300">RATE_LIMIT_EXCEEDED</code> and a{" "}
        <code className="text-zinc-300">Retry-After</code> header in seconds.
      </p>
      <div className="overflow-x-auto rounded-lg border border-zinc-800 mb-8">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-left text-zinc-500">
              <th className="p-3">Plan</th>
              <th className="p-3">Requests / minute</th>
            </tr>
          </thead>
          <tbody className="text-zinc-300">
            {RATE_LIMIT_PLAN_ORDER.map((tier) => {
              const plan = PLANS.find((p) => p.id === tier);
              const label =
                plan?.name ??
                (tier === "ENTERPRISE" ? "Enterprise" : tier);
              return (
                <tr key={tier} className="border-b border-zinc-800/50">
                  <td className="p-3 font-medium">{label}</td>
                  <td className="p-3 font-mono">{PLAN_RATE_LIMITS_PER_MINUTE[tier]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="list-disc list-inside space-y-2 text-zinc-400 text-sm mb-8">
        <li>
          Response headers: <code className="text-zinc-300">X-RateLimit-Limit</code>,{" "}
          <code className="text-zinc-300">X-RateLimit-Remaining</code>,{" "}
          <code className="text-zinc-300">X-RateLimit-Reset</code> (minute window)
        </li>
        <li>
          Monthly quota headers: <code className="text-zinc-300">X-Quota-Limit</code>,{" "}
          <code className="text-zinc-300">X-Quota-Remaining</code>
        </li>
        <li>
          Starter <strong className="text-zinc-300">trials</strong> use a tighter per-minute cap
          than paid Starter — see below.
        </li>
      </ul>

      {isStarterTrialOfferActive() ? (
        <>
          <DocHeading id="starter-trial">Starter trial fair use</DocHeading>
          <p className="text-zinc-400 text-sm mb-4">
            The limited-time {STARTER_TRIAL_DAYS}-day Starter trial (card required; one per account)
            is for evaluating live alerts and higher limits. You must activate Free first (create a
            monitor or run a test API call) before checkout offers the trial. Trials share Starter
            entitlements with extra fair-use controls. See also our{" "}
            <Link href="/acceptable-use" className="text-sky-400 hover:underline">
              Acceptable Use Policy
            </Link>
            .
          </p>
          <ul className="list-disc list-inside space-y-2 text-zinc-400 text-sm mb-4">
            <li>
              Activation required: at least one monitor or one successful API call on Free before
              the Starter trial is available at checkout
            </li>
            <li>
              Trial per-minute limit:{" "}
              <code className="text-zinc-300">{STARTER_TRIAL_RATE_LIMIT_PER_MINUTE}</code>{" "}
              requests/minute (paid Starter:{" "}
              <code className="text-zinc-300">{PLAN_RATE_LIMITS_PER_MINUTE.BASIC}</code>)
            </li>
            <li>
              Trial daily soft cap:{" "}
              <code className="text-zinc-300">
                {STARTER_TRIAL_DAILY_SOFT_CAP.toLocaleString()}
              </code>{" "}
              API calls per UTC day. Exceeding returns HTTP 429 with code{" "}
              <code className="text-zinc-300">TRIAL_DAILY_LIMIT</code>
            </li>
            <li>
              Do not use trials for multi-account farming, production-scale extraction, or to
              circumvent Free/paid limits
            </li>
            <li>
              We may cancel a trial and suspend API access for fair-use or AUP violations (no charge
              for the trial period). Suspended accounts may have monitors paused — see plan changes
              below.
            </li>
          </ul>
          <p className="text-zinc-500 text-sm mb-8">
            After the trial converts to paid Starter, the paid per-minute limit applies and the
            trial daily soft cap no longer applies.
          </p>
        </>
      ) : null}

      <DocHeading id="monitor-quota">Monitor quota</DocHeading>
      <ul className="list-disc list-inside space-y-2 text-zinc-400 text-sm mb-8">
        <li>Monitor polling does not consume API quota</li>
        <li>
          Active monitor count limited by plan (Free: {PLAN_MONITOR_LIMITS.FREE}, Starter:{" "}
          {PLAN_MONITOR_LIMITS.BASIC})
        </li>
        <li>
          Minimum check interval enforced per plan (Free: {PLAN_MONITOR_MIN_INTERVAL.FREE}s,
          Starter+: {PLAN_MONITOR_MIN_INTERVAL.BASIC}s) — see Monitors doc
        </li>
        <li>
          Free can save a webhook URL and send test pings;{" "}
          <strong className="text-zinc-300">live monitor.hit delivery requires Starter+</strong>
        </li>
      </ul>

      <DocHeading id="plan-changes">Plan changes &amp; downgrades</DocHeading>
      <p className="text-zinc-400 text-sm mb-4">
        When your plan changes (upgrade, downgrade, trial end/cancel, or account suspension),
        monitor and webhook entitlements are adjusted to match the new plan.
      </p>
      <ul className="list-disc list-inside space-y-2 text-zinc-400 text-sm mb-8">
        <li>
          <strong className="text-zinc-300">Downgrade to Free</strong> (including after a canceled
          trial): at most {PLAN_MONITOR_LIMITS.FREE} monitor stays within Free limits; any extras
          are paused. Check intervals below Free&apos;s minimum are raised to{" "}
          {PLAN_MONITOR_MIN_INTERVAL.FREE}s.
        </li>
        <li>
          <strong className="text-zinc-300">Webhooks:</strong> live hit delivery stops on Free.
          Saved URLs may remain for configuration/testing; resume live delivery by upgrading to
          Starter+.
        </li>
        <li>
          <strong className="text-zinc-300">AUP / fair-use suspension:</strong> we may pause
          monitors and deactivate API keys in addition to canceling a trial. See the{" "}
          <Link href="/acceptable-use" className="text-sky-400 hover:underline">
            Acceptable Use Policy
          </Link>
          .
        </li>
        <li>Upgrading restores higher monitor counts, faster intervals, and live webhooks.</li>
      </ul>

      <DocHeading id="errors">HTTP errors</DocHeading>
      <div className="overflow-x-auto rounded-lg border border-zinc-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-left text-zinc-500">
              <th className="p-3">Code</th>
              <th className="p-3">Meaning</th>
            </tr>
          </thead>
          <tbody className="text-zinc-300">
            <tr className="border-b border-zinc-800/50">
              <td className="p-3 font-mono">401</td>
              <td className="p-3">Missing or invalid API key</td>
            </tr>
            <tr className="border-b border-zinc-800/50">
              <td className="p-3 font-mono">403</td>
              <td className="p-3">Plan limit (monitors, webhooks, interval)</td>
            </tr>
            <tr className="border-b border-zinc-800/50">
              <td className="p-3 font-mono">404</td>
              <td className="p-3">User or tweet not found</td>
            </tr>
            <tr className="border-b border-zinc-800/50">
              <td className="p-3 font-mono">429</td>
              <td className="p-3">
                Monthly quota exceeded (<code className="text-zinc-400">QUOTA_EXCEEDED</code>),
                per-minute rate limit (
                <code className="text-zinc-400">RATE_LIMIT_EXCEEDED</code>), or Starter trial
                daily fair-use cap (
                <code className="text-zinc-400">TRIAL_DAILY_LIMIT</code>)
              </td>
            </tr>
            <tr>
              <td className="p-3 font-mono">502/503</td>
              <td className="p-3">Upstream data source unavailable</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p className="text-zinc-500 text-sm mt-8">
        Upgrade anytime in{" "}
        <Link href="/dashboard/billing" className="text-sky-400 hover:underline">
          Dashboard → Billing
        </Link>
        . See also{" "}
        <Link href="/pricing" className="text-sky-400 hover:underline">
          Pricing
        </Link>{" "}
        and{" "}
        <Link href="/docs/compare/pricing" className="text-sky-400 hover:underline">
          Pricing vs official X API
        </Link>
        .
      </p>
    </>
  );
}
