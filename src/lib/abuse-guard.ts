/**
 * Emergency abuse heuristics — block farm/probe signups and API keys
 * without waiting for manual bans. Keep patterns tight to avoid false positives.
 */

const BANNED_DETAIL_PREFIX = "BANNED_";

const BLOCKED_EMAIL_RES: RegExp[] = [
  /@businessmkt\./i,
  /@nghienplus\./i,
  /\.io\.vn$/i,
  /@example\.(com|org)$/i,
  /^[^@]*lpongaycg6/i,
  /^(nguyentaivinh86vn|nguyentaivinhbmtvn|taivinhbds|ngtaivinh86|nhatanhminhkhoibmt|igbotbotting|probemviusapv)@/i,
];

/** Random-looking outlook locals used by signup bots (8+ alnum, no dots). */
export function isOutlookRandomLocal(email: string): boolean {
  const [local, domain] = email.toLowerCase().split("@");
  return domain === "outlook.com" && /^[a-z0-9]{8,}$/.test(local || "");
}

export function isBlockedAbuseEmail(email: string): boolean {
  const e = email.trim().toLowerCase();
  if (!e) return false;
  if (BLOCKED_EMAIL_RES.some((re) => re.test(e))) return true;
  if (isOutlookRandomLocal(e)) return true;
  return false;
}

export function isBannedUserDetail(signupSourceDetail: string | null | undefined): boolean {
  return Boolean(signupSourceDetail?.startsWith(BANNED_DETAIL_PREFIX));
}

/** In-memory IP rate limit for register (per server instance). */
const registerHits = new Map<string, { count: number; resetAt: number }>();

export function consumeRegisterIpLimit(
  ip: string,
  limit = 5,
  windowMs = 60 * 60 * 1000
): { allowed: boolean; remaining: number } {
  const key = ip || "unknown";
  const now = Date.now();
  let row = registerHits.get(key);
  if (!row || now >= row.resetAt) {
    row = { count: 0, resetAt: now + windowMs };
    registerHits.set(key, row);
  }
  row.count += 1;
  // opportunistic prune
  if (registerHits.size > 5000) {
    for (const [k, v] of registerHits) {
      if (now >= v.resetAt) registerHits.delete(k);
    }
  }
  return { allowed: row.count <= limit, remaining: Math.max(0, limit - row.count) };
}

export function clientIp(request: Request): string {
  const xf = request.headers.get("x-forwarded-for");
  if (xf) return xf.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}
