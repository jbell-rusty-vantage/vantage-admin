"use client";
/**
 * Today (`/`). Owner: Pulse · Finance · Systems · Websites (approved second revision, December 17, 2026), with each
 * tab's time window on the right of the strip. Manager: the shared Operations board only. Admin lands on Leads.
 * An Owner's old links (`?tab=money|team|operations`) are sent to their new home (`legacyOwnerTodayRedirect`).
 *
 * Today chunks: T1 shipped Pulse. Finance shows the earlier Money view until T2; Systems and Websites point to the
 * existing pages until T3 and T4.
 */
import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { DailyOperationsPage } from "@/components/daily/daily-shell";
import { useNowMs } from "@/components/daily/use-now";
import { useDashboardRole } from "@/components/layout/dashboard-role-context";
import { CrmCard, SkeletonLine, Tabs, formatLongDay, formatTime } from "@/components/ui/crm";
import { MoneyTab } from "./money-tab";
import { PulseTab, useTodaySummary } from "./pulse-view";
import { pulseCopy } from "./pulse-model";
import {
  legacyOwnerTodayRedirect,
  parseTodayTab,
  TODAY_ADMIN_REDIRECT,
  todayTabHref,
  todayTabsFor,
  type TodayRole,
  type TodayTab,
} from "./today-url";

export const todayPageCopy = {
  title: "Today",
  tabsLabel: "Today sections",
  clockUnknown: "New York",
  redirecting: "Opening…",
  systemsWindow: (time: string) => `System status · ${time}`,
  websitesWindow: (time: string) => `Today through ${time}`,
  interim: {
    finance: "The approved Finance view (binder less refunds by rep) comes next. Until then this is the earlier Money view.",
    systems: { body: "The Systems summary (MongoDB, both Master Sheets and Granot Sync) comes in a later Today update.", link: "Open Systems", href: "/systems" },
    websites: { body: "Website traffic and lead rate come in a later Today update.", link: "Open website metrics", href: "/systems?tab=websites" },
  },
} as const;

/** "Thursday, Dec 17 · 2:30 PM ET"; just "New York" until the browser clock is known (no hydration mismatch). */
export function todaySubtitle(nowMs: number | undefined): string {
  if (nowMs === undefined) return todayPageCopy.clockUnknown;
  return `${formatLongDay(nowMs)} · ${formatTime(nowMs)} ET`;
}

/** The window each tab reports on, shown at the right of the tab strip. */
export function todayWindow(tab: TodayTab, nowMs: number | undefined, pulseAsOf?: string): string | null {
  if (tab === "pulse") {
    const at = pulseAsOf ?? nowMs;
    return at === undefined ? null : pulseCopy.compared(formatTime(at));
  }
  if (nowMs === undefined) return null;
  if (tab === "systems") return todayPageCopy.systemsWindow(formatTime(nowMs));
  if (tab === "websites") return todayPageCopy.websitesWindow(formatTime(nowMs));
  return null;
}

/** The Today header and tab strip. Pure over its props; a manager gets no strip (Operations is all they have). */
export function TodayChrome({ role, tab, nowMs, windowText }: { role: TodayRole; tab: TodayTab; nowMs: number | undefined; windowText?: string | null }) {
  const tabs = todayTabsFor(role);
  return (
    <div className="tp-chrome">
      <header className="tp-header">
        <h1 className="crm-title">{todayPageCopy.title}</h1>
        <span className="tp-clock" suppressHydrationWarning>
          {todaySubtitle(nowMs)}
        </span>
      </header>
      {tabs.length > 1 ? (
        <div className="tp-tabs">
          <Tabs<TodayTab> tabs={tabs} value={tab} hrefFor={todayTabHref} label={todayPageCopy.tabsLabel} />
          {windowText ? <span className="tp-window">{windowText}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

function TodayLoading() {
  return (
    <div className="crm-page" style={{ padding: 0 }} aria-busy="true" aria-label={todayPageCopy.redirecting}>
      <CrmCard>
        <div className="crm-stack" style={{ padding: 16 }}>
          <SkeletonLine width="30%" height={18} />
          <SkeletonLine />
          <SkeletonLine width="70%" />
        </div>
      </CrmCard>
    </div>
  );
}

/** Systems and Websites until T3 and T4: a pointer to the page that has the data today. */
export function InterimTab({ tab }: { tab: "systems" | "websites" }) {
  const copy = todayPageCopy.interim[tab];
  return (
    <section className="today-card tp-interim" data-testid={`today-${tab}-interim`}>
      <p>{copy.body}</p>
      <Link className="tp-link" href={copy.href}>
        {copy.link}
      </Link>
    </section>
  );
}

function OwnerPulseWindow({ role, tab, nowMs }: { role: TodayRole; tab: TodayTab; nowMs: number | undefined }) {
  const summary = useTodaySummary();
  return <TodayChrome role={role} tab={tab} nowMs={nowMs} windowText={todayWindow(tab, nowMs, summary.data?.as_of)} />;
}

export function TodayPage() {
  const role = useDashboardRole();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nowMs = useNowMs();
  const legacy = legacyOwnerTodayRedirect(new URLSearchParams(searchParams.toString()), role);

  useEffect(() => {
    if (role === "admin") router.replace(TODAY_ADMIN_REDIRECT);
    else if (legacy) router.replace(legacy);
  }, [role, router, legacy]);

  if ((role !== "owner" && role !== "manager") || legacy) return <TodayLoading />;

  const tab = parseTodayTab(searchParams.get("tab"), role);
  return (
    <div className="crm-page tp-root" style={{ padding: 0 }} data-today-tab={tab}>
      {tab === "pulse" ? <OwnerPulseWindow role={role} tab={tab} nowMs={nowMs} /> : <TodayChrome role={role} tab={tab} nowMs={nowMs} windowText={todayWindow(tab, nowMs)} />}
      {tab === "pulse" ? <PulseTab /> : null}
      {tab === "operations" ? (
        <Suspense fallback={<TodayLoading />}>
          <DailyOperationsPage embedded />
        </Suspense>
      ) : null}
      {tab === "finance" ? (
        <div className="tp-page">
          <p className="tp-interim-note">{todayPageCopy.interim.finance}</p>
          <div className="tp-interim-money">
            <MoneyTab />
          </div>
        </div>
      ) : null}
      {tab === "systems" || tab === "websites" ? <InterimTab tab={tab} /> : null}
    </div>
  );
}
