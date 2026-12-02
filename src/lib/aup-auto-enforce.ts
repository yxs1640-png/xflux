import "server-only";

import { MonitorStatus, PlanTier } from "@prisma/client";
import { Resend } from "resend";
import { isBannedUserDetail } from "@/lib/abuse-guard";
import { prisma } from "@/lib/db";
import { FEEDBACK_FROM_EMAIL } from "@/lib/feedback-config";
import { enforcePlanLimits } from "@/lib/plan-limits";
import { getStripe } from "@/lib/stripe";

/** Trial burn that looks like farm search abuse (not normal product use). */
const QUOTA_FAST_BURN = 15_000;
const FAST_BURN_WINDOW_MS = 72 * 60 * 60 * 1000;
const QUOTA_HARD_CAP_TRIAL = 50_000;
const MIN_KEYS_FOR_FAST_BURN = 3;
const ABUSE_MONITOR_MAX_INTERVAL_SEC = 5;

const recentChecks = new Map<string, number>();
const CHECK_COOLDOWN_MS = 60_000;

export type AupAutoAction =
  | { action: "skip"; reason: string }
  | { action: "enforced"; tag: string; email: string; emailSent: boolean };

function suspensionEmailHtml(): string {
  return `
  <p>Hi,</p>
  <p>We've suspended API access on this account for activity that violates our
  <a href="https://www.xfluxapi.com/acceptable-use">Acceptable Use Policy</a>
  (automated high-volume search / abuse of the free trial).</p>
  <p>Your Starter trial has been canceled and you will not be charged for it.
  Existing API keys on this account have been deactivated.</p>
  <p>If you believe this was a mistake, reply to this email.</p>
  <p>Thanks,<br>XFlux Support</p>
`;
}

async function sendSuspensionEmail(to: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return false;
  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: FEEDBACK_FROM_EMAIL,
      to,
      replyTo: "support@xfluxapi.com",
      subject: "XFlux account access suspended",
      html: suspensionEmailHtml(),
    });
    return !error;
  } catch {
    return false;
  }
}

/**
 * High-confidence trial abuse: fast quota burn + multi-key or sub-5s monitor
 * without webhook. Paid active customers are never auto-enforced here.
 */
export async function maybeAutoEnforceAup(userId: string): Promise<AupAutoAction> {
  const now = Date.now();
  const last = recentChecks.get(userId) ?? 0;
  if (now - last < CHECK_COOLDOWN_MS) {
    return { action: "skip", reason: "cooldown" };
  }
  recentChecks.set(userId, now);
  if (recentChecks.size > 2000) {
    for (const [id, ts] of recentChecks) {
      if (now - ts > CHECK_COOLDOWN_MS * 5) recentChecks.delete(id);
    }
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      planTier: true,
      subscriptionStatus: true,
      signupSourceDetail: true,
      quotaUsed: true,
      starterTrialUsedAt: true,
      stripeSubscriptionId: true,
      apiKeys: { where: { isActive: true }, select: { id: true } },
      monitorTasks: {
        where: { isActive: true },
        select: { checkInterval: true, webhookUrl: true },
      },
    },
  });

  if (!user) return { action: "skip", reason: "missing_user" };
  if (isBannedUserDetail(user.signupSourceDetail)) {
    return { action: "skip", reason: "already_banned" };
  }
  if (user.subscriptionStatus !== "trialing") {
    return { action: "skip", reason: "not_trialing" };
  }

  const keyCount = user.apiKeys.length;
  const abuseMonitor = user.monitorTasks.some(
    (m) =>
      m.checkInterval <= ABUSE_MONITOR_MAX_INTERVAL_SEC && !m.webhookUrl?.trim()
  );
  const trialStarted = user.starterTrialUsedAt?.getTime() ?? null;
  const withinFastWindow =
    trialStarted != null && now - trialStarted <= FAST_BURN_WINDOW_MS;

  const fastBurnPattern =
    withinFastWindow &&
    user.quotaUsed >= QUOTA_FAST_BURN &&
    (keyCount >= MIN_KEYS_FOR_FAST_BURN || abuseMonitor);
  const hardCap = user.quotaUsed >= QUOTA_HARD_CAP_TRIAL;

  if (!fastBurnPattern && !hardCap) {
    return { action: "skip", reason: "below_threshold" };
  }

  const day = new Date().toISOString().slice(0, 10);
  const tag = `BANNED_AUP_AUTO_${day}`;

  // Claim ban slot first (idempotent under concurrent requests).
  const claimed = await prisma.user.updateMany({
    where: {
      id: userId,
      OR: [
        { signupSourceDetail: null },
        { signupSourceDetail: { not: { startsWith: "BANNED_" } } },
      ],
    },
    data: {
      signupSourceDetail: tag,
      planTier: "FREE",
      quotaLimit: 1000,
      stripeSubscriptionId: null,
      stripePriceId: null,
      subscriptionStatus: "canceled",
      subscriptionPeriodEnd: null,
    },
  });
  if (claimed.count === 0) {
    return { action: "skip", reason: "race_already_banned" };
  }

  await prisma.apiKey.updateMany({
    where: { userId, isActive: true },
    data: { isActive: false },
  });

  // Align intervals / excess monitors to Free, then pause ALL monitors for bans
  // (stricter than a normal Free downgrade, which may keep 1 active monitor).
  try {
    await enforcePlanLimits(userId, PlanTier.FREE, PlanTier.BASIC);
  } catch (err) {
    console.error("[aup-auto-enforce] enforcePlanLimits failed", {
      userId,
      err: err instanceof Error ? err.message : err,
    });
  }
  await prisma.monitorTask.updateMany({
    where: { userId, isActive: true },
    data: { isActive: false, status: MonitorStatus.PAUSED },
  });

  if (user.stripeSubscriptionId) {
    try {
      await getStripe().subscriptions.cancel(user.stripeSubscriptionId, {
        cancellation_details: {
          comment: "Auto AUP: high-volume search / free trial abuse",
        },
      });
    } catch (err) {
      console.error("[aup-auto-enforce] stripe cancel failed", {
        userId,
        err: err instanceof Error ? err.message : err,
      });
    }
  }

  const emailSent = await sendSuspensionEmail(user.email);
  console.warn("[aup-auto-enforce] enforced", {
    userId,
    email: user.email,
    quotaUsed: user.quotaUsed,
    keyCount,
    abuseMonitor,
    hardCap,
    emailSent,
    tag,
  });

  return { action: "enforced", tag, email: user.email, emailSent };
}

/** Non-blocking hook for the API request path. */
export function scheduleAupAutoEnforce(userId: string): void {
  void maybeAutoEnforceAup(userId).catch((err) => {
    console.error("[aup-auto-enforce] unexpected", err);
  });
}
