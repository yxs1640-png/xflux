import Link from "next/link";

type BillingActivationHintProps = {
  quotaUsed: number;
  monitorCount?: number;
};

export function BillingActivationHint({
  quotaUsed,
  monitorCount = 0,
}: BillingActivationHintProps) {
  if (quotaUsed > 0 || monitorCount > 0) return null;

  return (
    <div className="mb-6 rounded-lg border border-zinc-700 bg-zinc-900/40 px-4 py-3 text-sm text-zinc-300">
      <p className="font-medium text-white">Try Free before you pay</p>
      <p className="mt-1 text-zinc-400">
        Watch an @account or run a one-click API test. Starter trial unlocks after you&apos;ve
        activated — so you upgrade for live Discord/Slack alerts and more monitors, not guesswork.
      </p>
      <div className="mt-2 flex flex-wrap gap-3">
        <Link href="/dashboard/monitors" className="text-sky-400 hover:text-sky-300">
          Add a monitor →
        </Link>
        <Link href="/dashboard" className="text-sky-400 hover:text-sky-300">
          Getting started →
        </Link>
      </div>
    </div>
  );
}
