import "server-only";

import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.google",
  "kubernetes.default",
  "kubernetes.default.svc",
]);

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return true;
  }
  if (host === "metadata" || host.endsWith(".metadata.google.internal")) return true;
  return false;
}

/** IPv4 / IPv6 addresses that must never be webhook targets (SSRF). */
export function isPrivateOrReservedIp(ip: string): boolean {
  const v = ip.toLowerCase();
  if (net.isIPv4(v)) {
    const parts = v.split(".").map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (net.isIPv6(v)) {
    if (v === "::1" || v === "::") return true;
    // IPv4-mapped :ffff:x.x.x.x
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (mapped?.[1]) return isPrivateOrReservedIp(mapped[1]);
    // Unique local fc00::/7, link-local fe80::/10
    if (v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb")) {
      return true;
    }
    return false;
  }

  return true; // unknown → reject
}

export type SafeWebhookUrlResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

/**
 * Validate webhook URL for SSRF: http(s) only, no private/loopback/link-local
 * hosts (literal IP or after DNS lookup).
 */
export async function assertSafeWebhookUrl(raw: string): Promise<SafeWebhookUrlResult> {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return { ok: false, error: "Invalid webhook URL" };
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    return { ok: false, error: "Webhook URL must use http or https" };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "Webhook URL must not include credentials" };
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "");
  if (!hostname || isBlockedHostname(hostname)) {
    return { ok: false, error: "Webhook host is not allowed" };
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      return { ok: false, error: "Webhook host is not allowed" };
    }
    return { ok: true, url: parsed.toString() };
  }

  try {
    const answers = await dns.lookup(hostname, { all: true, verbatim: true });
    if (!answers.length) {
      return { ok: false, error: "Webhook host could not be resolved" };
    }
    for (const { address } of answers) {
      if (isPrivateOrReservedIp(address)) {
        return { ok: false, error: "Webhook host resolves to a private address" };
      }
    }
  } catch {
    return { ok: false, error: "Webhook host could not be resolved" };
  }

  return { ok: true, url: parsed.toString() };
}
