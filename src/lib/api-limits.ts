import { PlanTier } from "@prisma/client";
import { NextResponse } from "next/server";
import { scheduleAupAutoEnforce } from "./aup-auto-enforce";
import { checkAndConsumeQuota } from "./quota";
import {
  applyQuotaHeaders,
  applyRateLimitHeaders,
  checkAndConsumeRateLimit,
  checkAndConsumeTrialDailyCap,
  rateLimitExceededResponse,
  RateLimitSnapshot,
} from "./rate-limit";

export type ApiLimitsResult =
  | {
      ok: true;
      quota: { remaining: number; limit: number };
      rateLimit: RateLimitSnapshot;
    }
  | { ok: false; response: NextResponse };

export async function enforceApiRequestLimits(
  userId: string,
  planTier: PlanTier,
  subscriptionStatus?: string | null
): Promise<ApiLimitsResult> {
  const rateLimit = await checkAndConsumeRateLimit(
    userId,
    planTier,
    subscriptionStatus
  );
  if (!rateLimit.allowed) {
    return { ok: false, response: rateLimitExceededResponse(rateLimit) };
  }

  if (subscriptionStatus === "trialing") {
    const daily = await checkAndConsumeTrialDailyCap(userId);
    if (!daily.allowed) {
      return {
        ok: false,
        response: rateLimitExceededResponse(daily, {
          code: "TRIAL_DAILY_LIMIT",
          window: "1d",
          error:
            "Starter trial daily fair-use limit exceeded — try again after UTC midnight, or upgrade",
        }),
      };
    }
  }

  const quota = await checkAndConsumeQuota(userId);
  if (!quota.allowed) {
    const needsVerify = !quota.emailVerified;
    const response = NextResponse.json(
      {
        error: needsVerify
          ? "Unverified email quota exceeded — verify your email to unlock 1,000 Free calls/month"
          : "Monthly quota exceeded",
        code: needsVerify ? "EMAIL_UNVERIFIED_QUOTA" : "QUOTA_EXCEEDED",
        limit: quota.limit,
        remaining: quota.remaining,
        verify_url: needsVerify ? "https://www.xfluxapi.com/dashboard" : undefined,
      },
      { status: 429 }
    );
    applyQuotaHeaders(response, quota);
    applyRateLimitHeaders(response, rateLimit);
    return { ok: false, response };
  }

  // Trial farm tripwire: high quota burn + multi-key / sub-5s monitor → ban + email.
  // Cheap no-op for normal users (cooldown + thresholds inside).
  if (quota.limit - quota.remaining >= 10_000) {
    scheduleAupAutoEnforce(userId);
  }

  return { ok: true, quota, rateLimit };
}

export function applyApiLimitHeaders(
  response: NextResponse,
  quota: { limit: number; remaining: number },
  rateLimit: Pick<RateLimitSnapshot, "limit" | "remaining" | "reset">
) {
  applyQuotaHeaders(response, quota);
  applyRateLimitHeaders(response, rateLimit);
}
