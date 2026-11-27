import { PlanTier } from "@prisma/client";
import { prisma } from "./db";
import {
  getEffectiveApiQuotaLimit,
  PLAN_LIMITS,
  UNVERIFIED_FREE_QUOTA,
} from "./quota-constants";

export { getEffectiveApiQuotaLimit, PLAN_LIMITS, UNVERIFIED_FREE_QUOTA };

export const PLAN_MONITOR_LIMITS: Record<PlanTier, number> = {
  FREE: 1,
  BASIC: 3,
  GROWTH: 8,
  PRO: 20,
  SCALE: 50,
  ENTERPRISE: 50,
};

/** Minimum check interval in seconds per plan tier */
export const PLAN_MONITOR_MIN_INTERVAL: Record<PlanTier, number> = {
  FREE: 300,
  BASIC: 1,
  GROWTH: 1,
  PRO: 1,
  SCALE: 1,
  ENTERPRISE: 1,
};

export function formatMonitorInterval(seconds: number): string {
  if (seconds >= 60 && seconds % 60 === 0) {
    const min = seconds / 60;
    return min === 1 ? "60s (1 min)" : `${seconds}s (${min} min)`;
  }
  return `${seconds}s`;
}

export function getDefaultMonitorInterval(planTier: PlanTier): number {
  return PLAN_MONITOR_MIN_INTERVAL[planTier];
}

/** Save webhook URL, test ping, rotate signing secret */
export const PLAN_WEBHOOK_CONFIGURE: Record<PlanTier, boolean> = {
  FREE: true,
  BASIC: true,
  GROWTH: true,
  PRO: true,
  SCALE: true,
  ENTERPRISE: true,
};

/** Deliver monitor.hit webhooks on real tweet matches */
export const PLAN_WEBHOOK_ACCESS: Record<PlanTier, boolean> = {
  FREE: false,
  BASIC: true,
  GROWTH: true,
  PRO: true,
  SCALE: true,
  ENTERPRISE: true,
};

/** Private custom signal boards per plan */
export const PLAN_CUSTOM_SIGNAL_LIMITS: Record<PlanTier, number> = {
  FREE: 1,
  BASIC: 3,
  GROWTH: 8,
  PRO: 15,
  SCALE: 30,
  ENTERPRISE: 30,
};

/** Max @accounts per custom signal board */
export const PLAN_CUSTOM_SIGNAL_ACCOUNT_LIMITS: Record<PlanTier, number> = {
  FREE: 5,
  BASIC: 10,
  GROWTH: 15,
  PRO: 20,
  SCALE: 25,
  ENTERPRISE: 25,
};

/** Pending public topic submissions per user (rolling) */
export const PLAN_SIGNAL_SUBMISSION_LIMITS: Record<PlanTier, number> = {
  FREE: 1,
  BASIC: 3,
  GROWTH: 5,
  PRO: 10,
  SCALE: 20,
  ENTERPRISE: 20,
};

export async function checkAndConsumeQuota(
  userId: string,
  cost = 1
): Promise<{
  allowed: boolean;
  remaining: number;
  limit: number;
  emailVerified: boolean;
}> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    return { allowed: false, remaining: 0, limit: 0, emailVerified: false };
  }

  const now = new Date();
  const resetAt = user.quotaResetAt;
  const monthPassed =
    now.getMonth() !== resetAt.getMonth() ||
    now.getFullYear() !== resetAt.getFullYear();

  let quotaUsed = user.quotaUsed;
  if (monthPassed) {
    quotaUsed = 0;
    await prisma.user.update({
      where: { id: userId },
      data: { quotaUsed: 0, quotaResetAt: now },
    });
  }

  const limit = getEffectiveApiQuotaLimit(user);
  const emailVerified = Boolean(user.emailVerifiedAt);
  if (quotaUsed + cost > limit) {
    return {
      allowed: false,
      remaining: Math.max(0, limit - quotaUsed),
      limit,
      emailVerified,
    };
  }

  await prisma.user.update({
    where: { id: userId },
    data: { quotaUsed: quotaUsed + cost },
  });

  return {
    allowed: true,
    remaining: limit - quotaUsed - cost,
    limit,
    emailVerified,
  };
}

export async function logApiCall(
  userId: string,
  endpoint: string,
  method: string,
  statusCode: number,
  responseTime: number,
  client?: string | null
) {
  // Cut egress: successful /search is the bulk of ApiLog volume. Errors still logged.
  if (statusCode < 400 && endpoint.includes("/search")) {
    return;
  }

  try {
    await prisma.apiLog.create({
      data: {
        userId,
        endpoint,
        method,
        statusCode,
        responseTime,
        client: client?.slice(0, 64) || null,
      },
    });
  } catch {
    // Never fail the API response because logging/egress failed.
  }
}

/** Normalize X-XFlux-Client / User-Agent into a short client tag for ApiLog. */
export function resolveApiClient(request: {
  headers: { get(name: string): string | null };
}): string | null {
  const explicit = request.headers.get("x-xflux-client")?.trim().toLowerCase();
  if (explicit) return explicit.slice(0, 64);

  const ua = request.headers.get("user-agent")?.trim() ?? "";
  if (/^XFlux-MCP\b/i.test(ua)) return "mcp";
  if (/xflux-mcp/i.test(ua)) return "mcp";
  return null;
}
