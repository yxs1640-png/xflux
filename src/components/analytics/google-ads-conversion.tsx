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
/** One activation→purchase-label ping per browser (value $1). */
const ACTIVATION_DEDUPE_KEY = "xflux_gads_activation_purchase";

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

type SignupConversionInput = {
  email?: string | null;
};

/** Fire primary Google Ads sign-up conversion on register (volume signal for bidding). */
export function fireGoogleAdsSignupConversion(input?: SignupConversionInput): void {
  setEnhancedConversionUserData(input?.email);
  fireConversion(getGoogleAdsSignupConversionSendTo());
}

type ActivationConversionInput = {
  email?: string | null;
  /** monitor | api_test */
  via?: string;
};

/**
 * Fire activation on the purchase conversion action with value=1 USD.
 * Keeps the primary sign-up action clean for learning; purchase action gets a
 * soft quality signal without waiting for a real $19 charge.
 */
export function fireGoogleAdsActivationConversion(
  input?: ActivationConversionInput
): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (localStorage.getItem(ACTIVATION_DEDUPE_KEY) === "1") return false;
  } catch {
    // private mode — still attempt fire
  }

  const sendTo = getGoogleAdsPurchaseConversionSendTo();
  if (!sendTo) return false;

  try {
    localStorage.setItem(ACTIVATION_DEDUPE_KEY, "1");
  } catch {
    // ignore
  }

  setEnhancedConversionUserData(input?.email);
  const tx = `activation_${input?.via ?? "product"}_${Date.now()}`;
  fireConversion(sendTo, {
    value: 1,
    currency: "USD",
    transaction_id: tx,
  });
  return true;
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
