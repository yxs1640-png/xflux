import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { PLANS, PAID_PLAN_COMING_SOON_LABEL } from "@/lib/constants";
import { isBillingCheckoutEnabled } from "@/lib/billing-config";
import {
  isStarterTrialOfferActive,
  STARTER_TRIAL_DAYS,
} from "@/lib/starter-trial-offer";
import { pageMetadata } from "@/lib/seo";
import { PricingProductJsonLd } from "@/components/seo/product-json-ld";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";

const trialLive = isStarterTrialOfferActive();

export const metadata = pageMetadata({
  title: "Pricing",
  description: trialLive
    ? `Transparent X/Twitter API and monitor pricing. Free: 1,000 calls/month + 1 monitor. Limited-time ${STARTER_TRIAL_DAYS}-day Starter trial (then $19/mo) for Discord/Slack alerts, more accounts, and faster checks.`
    : "Transparent X/Twitter API and monitor pricing. Free: 1,000 calls/month + 1 monitor. Starter from $19/mo for Discord/Slack alerts, more accounts, and faster checks.",
  path: "/pricing",
});

export default async function PricingPage() {
  // No session redirect — keeps /pricing statically cacheable for crawlers.
  const checkoutEnabled = isBillingCheckoutEnabled();
  const t = await getTranslations("pricing");

  return (
    <>
      <PricingProductJsonLd />
      <Header />
      <main className="pt-24 pb-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="text-center mb-16">
            <h1 className="text-4xl font-bold text-white">{t("title")}</h1>
            <p className="mt-4 text-zinc-400 max-w-xl mx-auto">{t("subtitle")}</p>
            {trialLive && (
              <p className="mt-3 text-sm text-sky-300/90">
                Limited-time: {STARTER_TRIAL_DAYS}-day Starter trial for live Discord/Slack alerts
                (card required). Start Free first, activate with a monitor or API test, then unlock
                the trial — one per account. Fair-use limits apply (see{" "}
                <Link href="/docs/limits#starter-trial" className="underline hover:text-sky-200">
                  docs
                </Link>
                ).
              </p>
            )}
            {!checkoutEnabled && (
              <p className="mt-3 text-sm text-amber-200/80">{t("paidComingSoon")}</p>
            )}
          </div>

          <div className="mb-12 mx-auto max-w-3xl rounded-xl border border-zinc-800 bg-zinc-900/40 p-6 text-center">
            <h2 className="text-lg font-semibold text-white mb-2">{t("compareBoxTitle")}</h2>
            <p className="text-sm text-zinc-400 mb-4">{t("compareBlurb")}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/docs/compare/pricing">
                <Button variant="outline" size="sm">
                  {t("compareCta")}
                </Button>
              </Link>
              <Link href="/use-cases/trading-alerts">
                <Button variant="outline" size="sm">
                  {t("tradingCta")}
                </Button>
              </Link>
              <Link href="/use-cases/ai-research">
                <Button variant="outline" size="sm">
                  {t("aiCta")}
                </Button>
              </Link>
              <Link href="/use-cases/crypto-alerts">
                <Button variant="outline" size="sm">
                  {t("cryptoCta")}
                </Button>
              </Link>
              <Link href="/monitor-twitter-account">
                <Button variant="outline" size="sm">
                  {t("monitorCta")}
                </Button>
              </Link>
              <Link href="/connect-slack-to-twitter">
                <Button variant="outline" size="sm">
                  {t("slackCta")}
                </Button>
              </Link>
              <Link href="/twitter-webhook">
                <Button variant="outline" size="sm">
                  {t("webhookCta")}
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {PLANS.map((plan) => (
              <Card
                key={plan.id}
                className={plan.highlighted ? "border-sky-500/50 ring-1 ring-sky-500/20 scale-105" : ""}
              >
                <CardHeader>
                  {plan.highlighted && (
                    <span className="text-xs font-medium text-sky-400 mb-2">{t("mostPopular")}</span>
                  )}
                  <CardTitle>{plan.name}</CardTitle>
                  <CardDescription>
                    <span className="text-4xl font-bold text-white">${plan.price}</span>
                    {plan.price > 0 && <span className="text-zinc-500">{t("perMonth")}</span>}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="mb-6 space-y-2 text-sm text-zinc-400">
                    <p>{t("apiCallsMonth", { quota: plan.quota })}</p>
                    <p>{t("monitorTasks", { monitors: plan.monitors })}</p>
                  </div>
                  <ul className="space-y-3 mb-8">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm text-zinc-300">
                        <Check className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  {plan.price === 0 || checkoutEnabled ? (
                    <Link href="/register">
                      <Button
                        variant={plan.highlighted ? "primary" : "outline"}
                        className="w-full"
                      >
                        {plan.cta}
                      </Button>
                    </Link>
                  ) : (
                    <Button variant="outline" className="w-full" disabled>
                      {PAID_PLAN_COMING_SOON_LABEL}
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
