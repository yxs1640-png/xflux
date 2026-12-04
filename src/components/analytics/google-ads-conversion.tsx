"use client";

import { normalizeEmailForEnhancedConversion } from "@/lib/google-ads-attribution";
import {
  getGoogleAdsPurchaseConversionSendTo,
  getGoogleAdsSignupConversionSendTo,
  getPlanPurchaseValueUsd,
  isPaidPlanTierForAds,
} from "@/lib/google-ads-config";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

const PURCHASE_DEDUPE_PREFIX = "xflux_gads_purchase:";
/** One activation conversion per browser — reuse the Ads “sign-up” conversion label. */
const ACTIVATION_DEDUPE_KEY = "xflux_gads_activation";

function hasGtmDebugParam(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).has("gtm_debug");
}

function setEnhancedConversionUserData(email: string | null | undefined): void {
  if (!email?.trim() || typeof window.gtag !== "function") return;

  window.gtag("set", "user_data", {
    email: normalizeEmailForEnhancedConversion(email),
  });
}

function fireConversion(
  sendTo: string | null,
  extra?: Record<string, string | number | boolean>
): void {
  if (!sendTo || typeof window.gtag !== "function") return;

  window.gtag("event", "conversion", {
    send_to: sendTo,
    transport_type: "beacon",
    ...(hasGtmDebugParam() ? { debug_mode: true } : {}),
    ...extra,
  });
}

type ActivationConversionInput = {
  email?: string | null;
  /** monitor | api_test — for future reporting only (not sent to Ads) */
  via?: string;
};

/**
 * Fire the primary Google Ads conversion on product activation
 * (first monitor created or first successful onboarding API test).
 * Uses NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_LABEL — same action formerly fired on register.
 */
export function fireGoogleAdsActivationConversion(
  input?: ActivationConversionInput
): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (localStorage.getItem(ACTIVATION_DEDUPE_KEY) === "1") return false;
  } catch {
    // private mode — still attempt fire without durable dedupe
  }

  const sendTo = getGoogleAdsSignupConversionSendTo();
  if (!sendTo) return false;

  try {
    localStorage.setItem(ACTIVATION_DEDUPE_KEY, "1");
  } catch {
    // ignore
  }

  setEnhancedConversionUserData(input?.email);
  fireConversion(sendTo);
  return true;
}

/**
 * @deprecated No-op. Primary Ads conversion now fires on activation
 * via {@link fireGoogleAdsActivationConversion}. Kept so old imports don’t break builds.
 */
export function fireGoogleAdsSignupConversion(_input?: ActivationConversionInput): void {
  // Intentionally empty — do not fire on register.
}

type PurchaseConversionInput = {
  planTier: string;
  transactionId?: string | null;
  valueUsd?: number | null;
  email?: string | null;
};

/** Fire Google Ads purchase conversion once per Stripe checkout / subscription id. */
export function fireGoogleAdsPurchaseConversion({
  planTier,
  transactionId,
  valueUsd,
  email,
}: PurchaseConversionInput): boolean {
  if (!isPaidPlanTierForAds(planTier)) return false;

  const sendTo = getGoogleAdsPurchaseConversionSendTo();
  if (!sendTo) return false;

  const tx = transactionId?.trim();
  if (tx) {
    const dedupeKey = `${PURCHASE_DEDUPE_PREFIX}${tx}`;
    if (sessionStorage.getItem(dedupeKey) === "1") return false;
    sessionStorage.setItem(dedupeKey, "1");
  }

  setEnhancedConversionUserData(email);

  const value = valueUsd ?? getPlanPurchaseValueUsd(planTier);
  fireConversion(sendTo, {
    ...(value != null ? { value, currency: "USD" } : {}),
    ...(tx ? { transaction_id: tx } : {}),
  });
  return true;
}
