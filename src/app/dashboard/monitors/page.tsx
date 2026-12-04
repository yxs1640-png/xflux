"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PlanTier } from "@prisma/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Webhook,
  Zap,
} from "lucide-react";
import { AnalyticsEvents } from "@/lib/analytics/events";
import { trackClientEvent } from "@/lib/analytics/client";
import { fireGoogleAdsActivationConversion } from "@/components/analytics/google-ads-conversion";
import { parseMonitorPrefillParams } from "@/lib/signals/monitor-cta";
import { starterPlanCta } from "@/lib/starter-trial-offer";
import { useSession } from "next-auth/react";

const starterUpgradeCta = starterPlanCta();

interface MonitorHit {
  id: string;
  tweetId: string;
  text: string;
  authorUsername: string;
  detectedAt: string;
}

interface WebhookDelivery {
  id: string;
  event: "TEST" | "HIT";
  status: "SUCCESS" | "FAILED";
  statusCode: number | null;
  responseTime: number | null;
  error: string | null;
  createdAt: string;
}

interface Monitor {
  id: string;
  targetUsername: string;
  keywords: string | null;
  isActive: boolean;
  status: "ACTIVE" | "PAUSED" | "ERROR";
  checkInterval: number;
  lastCheckAt: string | null;
  lastError: string | null;
  webhookUrl: string | null;
  hasWebhook: boolean;
  webhookSecret: string | null;
  hits: MonitorHit[];
  deliveries: WebhookDelivery[];
}

function formatRelativeTime(iso: string | null): string {
  if (!iso) return "Never";
  const diff = Date.now() - new Date(iso).getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return new Date(iso).toLocaleDateString();
}

function statusBadge(status: Monitor["status"], isActive: boolean) {
  if (!isActive || status === "PAUSED") {
    return <Badge variant="default">Paused</Badge>;
  }
  if (status === "ERROR") {
    return <Badge variant="warning">Error</Badge>;
  }
  return <Badge variant="success">Active</Badge>;
}

function MonitorWebhookPanel({
  monitor,
  canDeliverWebhooks,
  onUpdate,
}: {
  monitor: Monitor;
  canDeliverWebhooks: boolean;
  onUpdate: (m: Monitor, secret?: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(monitor.webhookUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [plainSecret, setPlainSecret] = useState<string | null>(null);

  useEffect(() => {
    setUrl(monitor.webhookUrl ?? "");
  }, [monitor.webhookUrl]);

  async function saveWebhook() {
    setSaving(true);
    const res = await fetch(`/api/monitors?id=${monitor.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ webhookUrl: url.trim() || null }),
    });
    setSaving(false);
    const data = await res.json();
    if (res.ok) {
      onUpdate(data.monitor, data.webhookSecretPlain);
      if (data.webhookSecretPlain) setPlainSecret(data.webhookSecretPlain);
      if (url.trim()) {
        trackClientEvent(AnalyticsEvents.WEBHOOK_CONFIGURED, { monitor_id: monitor.id });
        if (!canDeliverWebhooks) {
          alert(
            "Webhook URL saved. You can send Test pings on Free. Live hits require Starter ($19/mo)."
          );
        }
      }
    } else {
      alert(data.error || "Failed to save webhook");
    }
  }

  async function regenerateSecret() {
    if (!monitor.webhookUrl && !url.trim()) return;
    setSaving(true);
    const res = await fetch(`/api/monitors?id=${monitor.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regenerateSecret: true }),
    });
    setSaving(false);
    const data = await res.json();
    if (res.ok) {
      onUpdate(data.monitor, data.webhookSecretPlain);
      if (data.webhookSecretPlain) setPlainSecret(data.webhookSecretPlain);
    } else {
      alert(data.error || "Failed to rotate secret");
    }
  }

  async function testWebhook() {
    setTesting(true);
    const res = await fetch(`/api/monitors/${monitor.id}/webhook/test`, { method: "POST" });
    setTesting(false);
    const data = await res.json();
    if (res.ok) {
      onUpdate({ ...monitor, deliveries: data.deliveries });
      trackClientEvent(AnalyticsEvents.WEBHOOK_TESTED, {
        monitor_id: monitor.id,
        success: data.result.success,
        status_code: data.result.statusCode ?? null,
      });
      if (data.result.success) {
        const base = `Test delivered (${data.result.statusCode}, ${data.result.responseTime}ms)`;
        alert(
          canDeliverWebhooks
            ? base
            : `${base}\n\nLive hits are not sent on Free — upgrade to Starter ($19/mo) for automatic delivery when tweets match.`
        );
      } else {
        alert(`Test failed: ${data.result.error}`);
      }
    } else {
      alert(data.error || "Test failed");
    }
  }

  return (
    <div className="border-t border-zinc-800 pt-3">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 text-xs font-medium text-zinc-500 uppercase tracking-wide hover:text-zinc-300"
      >
        <Webhook className="h-3.5 w-3.5" />
        Webhook
        {monitor.hasWebhook && (
          <Badge variant="sky" className="text-[10px] py-0">Configured</Badge>
        )}
        {monitor.hasWebhook && !canDeliverWebhooks && (
          <Badge variant="warning" className="text-[10px] py-0">
            Test only
          </Badge>
        )}
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>

      {open && (
        <div className="mt-3 space-y-3">
          {!canDeliverWebhooks && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-3 space-y-2">
              <p className="text-sm text-amber-100/90">
                {monitor.hasWebhook
                  ? "URL saved — tests work. Live Discord/Slack posts need Starter so alerts fire when they tweet."
                  : "Free: save a URL and send test pings. Starter: they post → Discord/Slack fires automatically."}
              </p>
              <p className="text-xs text-zinc-500">
                Discord Incoming Webhook,{" "}
                <a
                  href="https://webhook.site"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-400 hover:underline"
                >
                  webhook.site
                </a>
                , or your HTTPS endpoint.
              </p>
              <Link href="/dashboard/billing">
                <Button size="sm" className="mt-1">
                  <Zap className="h-3.5 w-3.5" />
                  {starterUpgradeCta}
                </Button>
              </Link>
            </div>
          )}
          <p className="text-xs text-zinc-600">
            Discord and Slack incoming webhook URLs work directly — we format the message for you.
            Custom servers still receive signed XFlux JSON.{" "}
            <Link href="/twitter-discord-alerts" className="text-sky-400 hover:underline">
              Discord guide
            </Link>
          </p>
          <div className="flex flex-col sm:flex-row flex-wrap gap-2">
                <Input
                  placeholder="https://discord.com/api/webhooks/… or your server"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="w-full sm:flex-1 sm:min-w-[200px]"
                />
                <Button
                  size="md"
                  onClick={saveWebhook}
                  disabled={saving}
                  className="w-full sm:w-auto min-h-10"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
                </Button>
                {monitor.hasWebhook && (
                  <>
                    <Button size="sm" variant="outline" onClick={testWebhook} disabled={testing}>
                      {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : "Test"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={regenerateSecret} disabled={saving}>
                      Rotate secret
                    </Button>
                  </>
                )}
              </div>

              {(plainSecret || monitor.webhookSecret) && (
                <div className="rounded-md bg-zinc-900/80 p-3 text-xs">
                  <p className="text-zinc-500 mb-1">Signing secret</p>
                  {plainSecret ? (
                    <div className="flex items-center gap-2">
                      <code className="text-sky-400 break-all">{plainSecret}</code>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => navigator.clipboard.writeText(plainSecret)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <code className="text-zinc-400">{monitor.webhookSecret} (masked)</code>
                  )}
                  <p className="text-zinc-600 mt-2">
                    See{" "}
                    <Link href="/docs/webhooks" className="text-sky-400 hover:underline">
                      Webhook docs
                    </Link>{" "}
                    or{" "}
                    <Link href="/docs/integrations/make" className="text-sky-400 hover:underline">
                      Make.com guide
                    </Link>{" "}
                    for routing alerts.
                  </p>
                </div>
              )}

              {monitor.deliveries.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs text-zinc-600">Recent deliveries</p>
                  {monitor.deliveries.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center gap-2 text-xs text-zinc-500"
                    >
                      <Badge variant={d.status === "SUCCESS" ? "success" : "warning"}>
                        {d.status}
                      </Badge>
                      <span>{d.event}</span>
                      {d.statusCode != null && <span>{d.statusCode}</span>}
                      {d.responseTime != null && <span>{d.responseTime}ms</span>}
                      <span>{formatRelativeTime(d.createdAt)}</span>
                      {d.error && (
                        <span className="text-amber-500 truncate max-w-xs" title={d.error}>
                          {d.error}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
        </div>
      )}
    </div>
  );
}

export default function MonitorsPage() {
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const [planTier, setPlanTier] = useState<PlanTier>("FREE");
  const canDeliverWebhooks = planTier !== "FREE";
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [username, setUsername] = useState("");
  const [keywords, setKeywords] = useState("");
  const [suggestedAccounts, setSuggestedAccounts] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  async function fetchMonitors() {
    const res = await fetch("/api/monitors");
    if (res.ok) {
      const data = await res.json();
      setMonitors(data.monitors);
      if (data.planTier) setPlanTier(data.planTier);
    }
  }

  useEffect(() => {
    fetchMonitors();
    const interval = setInterval(fetchMonitors, 30_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const { add, accounts, keywords: prefillKeywords } = parseMonitorPrefillParams(searchParams);
    if (add) setUsername(add);
    if (accounts.length > 0) setSuggestedAccounts(accounts);
    if (prefillKeywords) setKeywords(prefillKeywords);
  }, [searchParams]);

  function updateMonitor(updated: Monitor) {
    setMonitors((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
  }

  async function createMonitor(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const hadKeywords = Boolean(keywords.trim());
    const res = await fetch("/api/monitors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUsername: username, keywords }),
    });
    setLoading(false);
    if (res.ok) {
      const data = await res.json();
      const created = (data.monitor?.targetUsername as string | undefined) ?? username;
      const nextSuggestion = suggestedAccounts.find(
        (handle) => handle.toLowerCase() !== created.replace(/^@/, "").toLowerCase()
      );
      setUsername(nextSuggestion ?? "");
      setKeywords("");
      fetchMonitors();
      trackClientEvent(AnalyticsEvents.MONITOR_CREATED, {
        has_keywords: hadKeywords,
        check_interval: data.monitor?.checkInterval,
        via: suggestedAccounts.length > 0 ? "signals_prefill" : undefined,
      });
      if (fireGoogleAdsActivationConversion({ email: session?.user?.email, via: "monitor" })) {
        trackClientEvent(AnalyticsEvents.ACTIVATION_COMPLETED, { via: "monitor" });
      }
    } else {
      const data = await res.json();
      const msg = typeof data.error === "string" ? data.error : "Failed to create monitor";
      if (res.status === 403 && /limit/i.test(msg)) {
        alert(`${msg}\n\nStarter unlocks more monitors + live Discord/Slack delivery.`);
        return;
      }
      alert(msg);
    }
  }

  async function deleteMonitor(id: string) {
    await fetch(`/api/monitors?id=${id}`, { method: "DELETE" });
    fetchMonitors();
  }

  async function toggleMonitor(m: Monitor) {
    await fetch(`/api/monitors?id=${m.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !m.isActive }),
    });
    fetchMonitors();
  }

  async function checkNow(id: string) {
    setCheckingId(id);
    const res = await fetch(`/api/monitors/${id}/check`, { method: "POST" });
    setCheckingId(null);
    if (res.ok) {
      const data = await res.json();
      if (data.monitor) updateMonitor(data.monitor);
      else fetchMonitors();

      const r = data.result;
      trackClientEvent(AnalyticsEvents.MONITOR_CHECKED, {
        monitor_id: id,
        new_hits: r?.newHits ?? 0,
        baselined: Boolean(r?.baselined),
        had_error: Boolean(r?.error),
      });
      if (r?.error) {
        alert(`Check failed: ${r.error}`);
      } else if (r?.baselined) {
        alert("Baseline set. Future checks will alert on new tweets only.");
      } else if (r?.newHits > 0) {
        alert(
          canDeliverWebhooks
            ? `Found ${r.newHits} new tweet(s).`
            : `Found ${r.newHits} new tweet(s) in Dashboard.\n\nWant Discord/Slack the moment they post? Starter unlocks live webhook delivery.`
        );
      } else {
        alert("Check complete. No new tweets since last check.");
      }
    } else {
      const data = await res.json();
      alert(data.error || "Check failed");
    }
  }

  const freeWithWebhook =
    !canDeliverWebhooks && monitors.some((m) => m.hasWebhook);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Monitors</h1>
        <p className="text-zinc-400">
          Track accounts for new tweets on your plan schedule. Use{" "}
          <strong className="text-white">Check now</strong> to poll immediately.{" "}
          <Link href="/docs/monitors" className="text-sky-400 hover:underline">
            Documentation
          </Link>
        </p>
      </div>

      {freeWithWebhook && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
          <div className="min-w-0 flex items-start gap-2">
            <Zap className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-sm text-zinc-200">
              Webhook URL saved — <strong className="text-white">tests work</strong>. Live
              Discord/Slack delivery needs Starter; hits still show in Dashboard on Free.
            </p>
          </div>
          <Link href="/dashboard/billing" className="shrink-0">
            <Button size="sm">
              {starterUpgradeCta}
            </Button>
          </Link>
        </div>
      )}

      <Card className="mb-6 border-sky-500/20 bg-sky-500/5">
        <CardContent className="pt-6">
          <p className="text-sm text-zinc-300 mb-3">
            <strong className="text-white">New here?</strong> Pick a workflow:
          </p>
          <ul className="text-sm text-zinc-400 space-y-1.5">
            <li>
              Trading / macro alerts —{" "}
              <Link href="/use-cases/trading-alerts" className="text-sky-400 hover:underline">
                setup guide
              </Link>
              ,{" "}
              <Link href="/docs/guides/trading-keywords" className="text-sky-400 hover:underline">
                keyword templates
              </Link>
            </li>
            <li>
              Slack / Telegram via Make.com —{" "}
              <Link href="/docs/integrations/make" className="text-sky-400 hover:underline">
                integration guide
              </Link>
            </li>
            <li>
              Custom backend —{" "}
              <Link href="/docs/webhooks" className="text-sky-400 hover:underline">
                webhook verification
              </Link>
            </li>
          </ul>
        </CardContent>
      </Card>

      <Card className="mb-6" id="add-monitor">
        <CardHeader>
          <CardTitle>Add Monitor</CardTitle>
          <CardDescription>
            Watch a user&apos;s new tweets. Hits show in Dashboard; attach Discord or Slack after
            you create the monitor.{" "}
            <Link href="/docs/guides/trading-keywords" className="text-sky-400 hover:underline">
              Keyword templates
            </Link>{" "}
            for macro, flow, and ticker filters.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {planTier === "FREE" && monitors.length >= 1 ? (
            <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-3">
              <p className="text-sm text-zinc-200">
                Free includes <strong className="text-white">1 monitor</strong>. Need a second
                account, faster checks, or live Discord/Slack? Upgrade to Starter.
              </p>
              <Link href="/dashboard/billing" className="inline-block mt-2">
                <Button size="sm">
                  <Zap className="h-3.5 w-3.5" />
                  {starterUpgradeCta}
                </Button>
              </Link>
            </div>
          ) : (
            <>
          {suggestedAccounts.length > 0 && (
            <div className="mb-4">
              <p className="text-xs text-zinc-500 mb-2">
                From the signal digest — Free includes 1 monitor, so pick the handle you want
                first.
              </p>
              <div className="flex flex-wrap gap-2">
                {suggestedAccounts.map((handle) => {
                  const selected = username.replace(/^@/, "").toLowerCase() === handle.toLowerCase();
                  const alreadyWatching = monitors.some(
                    (m) => m.targetUsername.toLowerCase() === handle.toLowerCase()
                  );
                  return (
                    <button
                      key={handle}
                      type="button"
                      onClick={() => setUsername(handle)}
                      className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                        selected
                          ? "border-sky-500 bg-sky-500/20 text-sky-200"
                          : alreadyWatching
                            ? "border-zinc-800 text-zinc-600"
                            : "border-zinc-700 text-zinc-300 hover:border-sky-500/40 hover:text-white"
                      }`}
                    >
                      @{handle}
                      {alreadyWatching ? " · added" : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <form
            onSubmit={createMonitor}
            className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:gap-4"
          >
            <Input
              placeholder="@username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full sm:max-w-xs"
              required
            />
            <Input
              placeholder="Keywords (optional, comma-separated)"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              className="w-full sm:max-w-xs"
            />
            <Button type="submit" disabled={loading} className="w-full sm:w-auto min-h-11">
              <Plus className="h-4 w-4" />
              Add Monitor
            </Button>
          </form>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your Monitors</CardTitle>
          <CardDescription>
            First check establishes a baseline — only newer tweets appear as hits.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {monitors.length === 0 ? (
            <p className="text-zinc-500 text-sm py-4">
              No monitors configured. Add one above to start tracking.
            </p>
          ) : (
            <div className="space-y-6">
              {monitors.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-zinc-800 p-4 space-y-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-white">@{m.targetUsername}</span>
                        {statusBadge(m.status, m.isActive)}
                      </div>
                      {m.keywords && (
                        <p className="text-sm text-zinc-500 mt-1">Keywords: {m.keywords}</p>
                      )}
                      <p className="text-xs text-zinc-600 mt-1">
                        Every {m.checkInterval}s · Last check {formatRelativeTime(m.lastCheckAt)}
                      </p>
                      {m.lastError && (
                        <p className="text-xs text-amber-500 mt-1 truncate" title={m.lastError}>
                          {m.lastError}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => checkNow(m.id)}
                        disabled={checkingId === m.id}
                        title="Check now"
                      >
                        {checkingId === m.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <RefreshCw className="h-4 w-4" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleMonitor(m)}
                        title={m.isActive ? "Pause" : "Resume"}
                      >
                        {m.isActive ? (
                          <Pause className="h-4 w-4" />
                        ) : (
                          <Play className="h-4 w-4" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => deleteMonitor(m.id)}
                        className="text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {m.hits.length > 0 ? (
                    <div className="space-y-2 border-t border-zinc-800 pt-3">
                      <p className="text-xs font-medium text-zinc-500 uppercase tracking-wide">
                        Recent hits
                      </p>
                      {m.hits.map((hit) => (
                        <div
                          key={hit.id}
                          className="rounded-md bg-zinc-900/50 px-3 py-2 text-sm"
                        >
                          <p className="text-zinc-300 line-clamp-2">{hit.text}</p>
                          <p className="text-xs text-zinc-600 mt-1">
                            {formatRelativeTime(hit.detectedAt)} · tweet {hit.tweetId}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-600 border-t border-zinc-800 pt-3">
                      No hits yet. Click refresh to run the first check.
                    </p>
                  )}

                  <MonitorWebhookPanel
                    monitor={m}
                    canDeliverWebhooks={canDeliverWebhooks}
                    onUpdate={(updated) => updateMonitor(updated)}
                  />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
