import { PlanTier } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "./db";

/** Max authenticated API requests per rolling calendar minute (fixed window). */
export const PLAN_RATE_LIMITS_PER_MINUTE: Record<PlanTier, number> = {
  /** Tightened after search-farm egress burn (was 10). */
  FREE: 3,
  BASIC: 30,
  GROWTH: 60,
  PRO: 120,
  SCALE: 300,
  ENTERPRISE: 600,
};

/**
 * Starter trial uses a tighter per-minute cap than paid BASIC (fair use).
 * Paid BASIC keeps PLAN_RATE_LIMITS_PER_MINUTE.BASIC.
 */
export const STARTER_TRIAL_RATE_LIMIT_PER_MINUTE = 10;

/** Soft daily call cap while subscriptionStatus === trialing (UTC day). */
export const STARTER_TRIAL_DAILY_SOFT_CAP = 8_000;

const WINDOW_MS = 60_000;

export type RateLimitSnapshot = {
  allowed: boolean;
  limit: number;
  remaining: number;
  reset: number;
  retryAfter: number;
};

export function getRateLimitWindowKey(now = Date.now()): string {
  return String(Math.floor(now / WINDOW_MS));
}

export function getRateLimitResetEpochSec(windowKey: string): number {
  return (Number(windowKey) + 1) * (WINDOW_MS / 1000);
}

export function getTrialDailyWindowKey(now = new Date()): string {
  return `day:${now.toISOString().slice(0, 10)}`;
}

export function getTrialDailyResetEpochSec(now = new Date()): number {
  const next = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  return Math.floor(next / 1000);
}

export function resolvePerMinuteLimit(
  planTier: PlanTier,
  subscriptionStatus?: string | null
): number {
  if (subscriptionStatus === "trialing" && planTier === "BASIC") {
    return STARTER_TRIAL_RATE_LIMIT_PER_MINUTE;
  }
  return PLAN_RATE_LIMITS_PER_MINUTE[planTier];
}

export async function checkAndConsumeRateLimit(
  userId: string,
  planTier: PlanTier,
  subscriptionStatus?: string | null
): Promise<RateLimitSnapshot & { count: number }> {
  const limit = resolvePerMinuteLimit(planTier, subscriptionStatus);
  const now = Date.now();
  const windowKey = getRateLimitWindowKey(now);
  const reset = getRateLimitResetEpochSec(windowKey);
  const retryAfter = Math.max(1, Math.ceil(reset - now / 1000));

  const row = await prisma.apiRateLimitWindow.upsert({
    where: {
      userId_windowKey: { userId, windowKey },
    },
    create: { userId, windowKey, count: 1 },
    update: { count: { increment: 1 } },
  });

  const allowed = row.count <= limit;

  return {
    allowed,
    limit,
    remaining: Math.max(0, limit - row.count),
    reset,
    retryAfter,
    count: row.count,
  };
}

/** UTC-day soft cap for Starter trials only. */
export async function checkAndConsumeTrialDailyCap(
  userId: string
): Promise<RateLimitSnapshot & { count: number }> {
  const now = new Date();
  const windowKey = getTrialDailyWindowKey(now);
  const reset = getTrialDailyResetEpochSec(now);
  const retryAfter = Math.max(1, reset - Math.floor(Date.now() / 1000));
  const limit = STARTER_TRIAL_DAILY_SOFT_CAP;

  const row = await prisma.apiRateLimitWindow.upsert({
    where: {
      userId_windowKey: { userId, windowKey },
    },
    create: { userId, windowKey, count: 1 },
    update: { count: { increment: 1 } },
  });

  const allowed = row.count <= limit;

  return {
    allowed,
    limit,
    remaining: Math.max(0, limit - row.count),
    reset,
    retryAfter,
    count: row.count,
  };
}

export function applyRateLimitHeaders(
  response: NextResponse,
  rateLimit: Pick<RateLimitSnapshot, "limit" | "remaining" | "reset">
) {
  response.headers.set("X-RateLimit-Limit", String(rateLimit.limit));
  response.headers.set("X-RateLimit-Remaining", String(rateLimit.remaining));
  response.headers.set("X-RateLimit-Reset", String(rateLimit.reset));
}

export function applyQuotaHeaders(
  response: NextResponse,
  quota: { limit: number; remaining: number }
) {
  response.headers.set("X-Quota-Limit", String(quota.limit));
  response.headers.set("X-Quota-Remaining", String(quota.remaining));
}

export function rateLimitExceededResponse(
  rateLimit: RateLimitSnapshot,
  options?: { code?: string; window?: string; error?: string }
): NextResponse {
  const response = NextResponse.json(
    {
      error: options?.error ?? "Rate limit exceeded",
      code: options?.code ?? "RATE_LIMIT_EXCEEDED",
      limit: rateLimit.limit,
      window: options?.window ?? "1m",
      retryAfter: rateLimit.retryAfter,
    },
    { status: 429 }
  );
  response.headers.set("Retry-After", String(rateLimit.retryAfter));
  applyRateLimitHeaders(response, { ...rateLimit, remaining: 0 });
  return response;
}
