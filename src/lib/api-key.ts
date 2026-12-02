import { PlanTier } from "@prisma/client";
import { isBannedUserDetail, isBlockedAbuseEmail } from "./abuse-guard";
import { prisma } from "./db";
import { hashApiKey } from "./api-key-crypto";

export async function validateApiKey(
  key: string | null
): Promise<{
  userId: string;
  apiKeyId: string;
  planTier: PlanTier;
  subscriptionStatus: string | null;
} | null> {
  if (!key || !key.startsWith("xflux_")) return null;

  const hash = hashApiKey(key);
  const apiKey = await prisma.apiKey.findFirst({
    where: { keyHash: hash, isActive: true },
    include: { user: true },
  });

  if (!apiKey) return null;

  const { user } = apiKey;
  if (
    user.quotaLimit <= 0 ||
    isBannedUserDetail(user.signupSourceDetail) ||
    isBlockedAbuseEmail(user.email)
  ) {
    return null;
  }

  // Skip lastUsedAt write — saves egress under abuse load.
  return {
    userId: apiKey.userId,
    apiKeyId: apiKey.id,
    planTier: user.planTier,
    subscriptionStatus: user.subscriptionStatus,
  };
}

export function extractApiKey(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return auth.slice(7);

  const headerKey = request.headers.get("x-api-key");
  if (headerKey) return headerKey;

  return null;
}
