import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { PlanChangeBannerSlot } from "@/components/billing/plan-change-banner-slot";
import { QuotaUpsellBannerSlot } from "@/components/billing/quota-upsell-banner-slot";
import { OnboardingChecklistSlot } from "@/components/dashboard/onboarding-checklist-slot";
import { MonitorAlertsBannerSlot } from "@/components/dashboard/monitor-alerts-banner-slot";
import { EmailVerifyBannerSlot } from "@/components/dashboard/email-verify-banner-slot";
import { requireDashboardSession } from "@/lib/dashboard-session";
import { isAdminEmail } from "@/lib/admin";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** Co-locate with Supabase (ap-south-1) to cut DB round-trip latency. */
export const preferredRegion = "bom1";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireDashboardSession();

  return (
    <DashboardShell isAdmin={isAdminEmail(session.user.email)}>
      <Suspense fallback={null}>
        <EmailVerifyBannerSlot />
      </Suspense>
      <Suspense fallback={null}>
        <PlanChangeBannerSlot />
      </Suspense>
      <Suspense fallback={null}>
        <QuotaUpsellBannerSlot />
      </Suspense>
      <Suspense fallback={null}>
        <OnboardingChecklistSlot />
      </Suspense>
      <Suspense fallback={null}>
        <MonitorAlertsBannerSlot />
      </Suspense>
      {children}
    </DashboardShell>
  );
}
