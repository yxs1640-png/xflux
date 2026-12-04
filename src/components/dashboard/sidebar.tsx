"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Key,
  BarChart3,
  Radar,
  Target,
  Settings,
  CreditCard,
  Zap,
  Sparkles,
  LogOut,
  BookOpen,
  Lightbulb,
  Radio,
  MessageSquare,
  LineChart,
  X,
} from "lucide-react";
import { signOut } from "next-auth/react";
import { MonitorAlertsNavItem } from "@/components/dashboard/monitor-alerts-nav-item";
import { LanguageSwitcher } from "@/components/layout/language-switcher";

const NAV = [
  { href: "/dashboard", labelKey: "overview" as const, icon: LayoutDashboard },
  { href: "/dashboard/api-keys", labelKey: "apiKeys" as const, icon: Key },
  { href: "/dashboard/usage", labelKey: "usage" as const, icon: BarChart3 },
  { href: "/dashboard/monitors", labelKey: "monitors" as const, icon: Radar },
  { href: "/dashboard/signals", labelKey: "mySignals" as const, icon: Sparkles },
  { href: "/dashboard/predictors", labelKey: "smartMoney" as const, icon: Target },
  { href: "/dashboard/billing", labelKey: "billing" as const, icon: CreditCard },
  { href: "/dashboard/settings", labelKey: "settings" as const, icon: Settings },
];

const RESOURCE_NAV = [
  { href: "/signals", labelKey: "signals" as const, icon: Radio },
  { href: "/docs", labelKey: "apiDocs" as const, icon: BookOpen },
  { href: "/use-cases", labelKey: "useCases" as const, icon: Lightbulb },
];

function isResourceNavActive(pathname: string, href: string): boolean {
  if (href === "/docs") return pathname === "/docs" || pathname.startsWith("/docs/");
  if (href === "/signals") return pathname === "/signals" || pathname.startsWith("/signals/");
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function DashboardSidebar({
  isAdmin = false,
  onNavigate,
  onClose,
}: {
  isAdmin?: boolean;
  onNavigate?: () => void;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const t = useTranslations("dashboard");
  const feedbackActive = pathname.startsWith("/dashboard/feedback");
  const opsActive = pathname.startsWith("/dashboard/ops");

  return (
    <aside className="flex h-full min-h-screen w-64 flex-col border-r border-zinc-800 bg-zinc-950">
      <div className="flex h-14 md:h-16 items-center justify-between gap-2 border-b border-zinc-800 px-4">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500">
            <Zap className="h-4 w-4 text-white" />
          </div>
          <span className="font-bold text-white truncate">XFlux</span>
        </div>
        <div className="flex items-center gap-1">
          <LanguageSwitcher compact />
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white md:hidden"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto p-4">
        <div className="space-y-1">
          {NAV.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href));
            const label = t(item.labelKey);

            if (item.href === "/dashboard/monitors") {
              return (
                <MonitorAlertsNavItem
                  key={item.href}
                  href={item.href}
                  label={label}
                  icon={item.icon}
                  active={active}
                  onNavigate={onNavigate}
                />
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors min-h-10",
                  active
                    ? "bg-sky-500/10 text-sky-400"
                    : "text-zinc-400 hover:bg-zinc-800/50 hover:text-white"
                )}
              >
                <item.icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
          {isAdmin ? (
            <>
              <Link
                href="/dashboard/ops"
                onClick={onNavigate}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors min-h-10",
                  opsActive
                    ? "bg-sky-500/10 text-sky-400"
                    : "text-zinc-400 hover:bg-zinc-800/50 hover:text-white"
                )}
              >
                <LineChart className="h-4 w-4" />
                {t("opsStats")}
              </Link>
              <Link
                href="/dashboard/feedback"
                onClick={onNavigate}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors min-h-10",
                  feedbackActive
                    ? "bg-sky-500/10 text-sky-400"
                    : "text-zinc-400 hover:bg-zinc-800/50 hover:text-white"
                )}
              >
                <MessageSquare className="h-4 w-4" />
                {t("feedbackInbox")}
              </Link>
            </>
          ) : null}
        </div>

        <div className="mt-6 border-t border-zinc-800 pt-6">
          <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            {t("resources")}
          </p>
          <div className="space-y-1">
            {RESOURCE_NAV.map((item) => {
              const active = isResourceNavActive(pathname, item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors min-h-10",
                    active
                      ? "bg-sky-500/10 text-sky-400"
                      : "text-zinc-300 hover:bg-zinc-800/50 hover:text-white"
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {t(item.labelKey)}
                </Link>
              );
            })}
          </div>
        </div>
      </nav>

      <div className="border-t border-zinc-800 p-4">
        <button
          onClick={() => {
            onNavigate?.();
            void signOut({ callbackUrl: "/" });
          }}
          className="flex w-full min-h-10 items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-zinc-400 hover:text-red-400 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          {t("signOut")}
        </button>
      </div>
    </aside>
  );
}
