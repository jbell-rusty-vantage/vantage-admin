"use client";
/**
 * The dashboard sidebar (dashboard-redesign-proposal/01-sidebar-and-information-architecture.md). Nine destinations
 * answer the Owner's questions — what needs me (Today), find this customer or job (Leads, Bookings), how is the team
 * doing (Outreach Desk), what can run for me (Automations: operations that read Granot and prepare updates, doc 17
 * first), where everything lives and how much room is left (Systems, doc 11b) — and push everything else behind
 * Insights and Setup. Nothing was deleted: the old destinations are
 * regrouped under tabs and reached by permanent redirects (`next.config.ts`).
 */
import { Fragment, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { icons } from "@/components/ui/crm/icons";
import type { LucideIcon } from "lucide-react";

export type DashboardNavKey = "today" | "leads" | "bookings" | "outreach-desk" | "automations" | "systems" | "studio" | "insights" | "setup";

export type DashboardNavItem = {
  key: DashboardNavKey;
  label: string;
  href: string;
  icon: LucideIcon;
  /** Other route prefixes this destination owns (old pages regrouped under it); they keep the item active. */
  activeFor: readonly string[];
  ownerOnly?: boolean;
  /** Sales Outreach Desk (P09b): the destinations a Manager sees. */
  managerVisible?: boolean;
  /** Which badge the sidebar shows next to the item (counts come from `useSidebarBadges`). */
  badge?: "bookings";
  /** Harbor Blue groups the Owner's tools under a "Workspace" label below the daily destinations. */
  group?: "workspace";
};

/** Roles that render the dashboard shell: the Owner, a generic Admin and (for Today → Operations only) a Manager. */
export type DashboardShellRole = "owner" | "admin" | "manager";

const extraPageTitles: { href: string; title: string }[] = [
  { href: "/leads/timeline", title: "Job Timeline" },
  { href: "/job-timeline", title: "Job Timeline" },
  { href: "/intakes", title: "Bookings to finish" },
  { href: "/bookings/sheet-queue", title: "Sheet queue" },
  { href: "/bookings/precise", title: "Precise Booking Form" },
  { href: "/bookings/new", title: "Book Lead" },
  { href: "/cancellations/new", title: "Record a cancellation" },
  { href: "/analytics", title: "Analytics" },
  { href: "/operations-registry", title: "Setup" },
  { href: "/granot-lifecycle", title: "Connections & health" },
  { href: "/ingestion", title: "Connections & health" },
  { href: "/extension", title: "People & access" },
  { href: "/testimonials", title: "Website" },
  { href: "/sales-intelligence", title: "Sales Intelligence" },
];

export const dashboardNavItems: readonly DashboardNavItem[] = [
  { key: "today", label: "Today", href: "/", icon: icons["today"], activeFor: ["/daily"], ownerOnly: true, managerVisible: true },
  { key: "leads", label: "Leads", href: "/leads", icon: icons["leads"], activeFor: ["/leads", "/job-timeline", "/manual", "/search"] },
  { key: "bookings", label: "Bookings", href: "/bookings", icon: icons["bookings"], activeFor: ["/bookings", "/intakes", "/cancellations"], badge: "bookings" },
  { key: "outreach-desk", label: "Outreach Desk", href: "/outreach-desk", icon: icons["outreach-desk"], activeFor: ["/outreach-desk", "/sales-intelligence"], ownerOnly: true, managerVisible: true },
  { key: "insights", label: "Insights", href: "/insights", icon: icons["insights"], activeFor: ["/insights", "/analytics"] },
  // Operations the Owner starts and approves (doc 17 Granot updates first; more Granot reads later). `/ingestion/granot`
  // redirects here, so it is not listed as an active prefix (its lifecycle sub-pages stay with Setup).
  { key: "studio", label: "Website Studio", href: "/studio", icon: icons["website-studio"], activeFor: ["/studio"], ownerOnly: true, group: "workspace" },
  { key: "automations", label: "Automations", href: "/automations", icon: icons["automations"], activeFor: ["/automations"], ownerOnly: true, group: "workspace" },
  // Where every property lives and how long until the database and the Master Sheets are full (doc 11b). Owner only;
  // its own tab, not a Setup section.
  { key: "systems", label: "Systems", href: "/systems", icon: icons["systems"], activeFor: ["/systems"], ownerOnly: true, group: "workspace" },
  {
    key: "setup",
    label: "Setup",
    href: "/setup",
    icon: icons.setup,
    group: "workspace",
    activeFor: ["/setup", "/operations-registry", "/granot-lifecycle", "/ingestion", "/extension", "/testimonials", "/settings"],
  },
];

function navItemVisible(adminRole: DashboardShellRole, item: DashboardNavItem): boolean {
  if (adminRole === "owner") return true;
  if (adminRole === "manager") return item.managerVisible === true;
  return !item.ownerOnly;
}

export function visibleDashboardNav(adminRole: DashboardShellRole): DashboardNavItem[] {
  return dashboardNavItems.filter((item) => navItemVisible(adminRole, item));
}

export const dashboardNavigation: DashboardNavItem[] = visibleDashboardNav("owner");

/** The role's home: the Owner and a Manager land on Today; an Admin has no Today and lands on Leads. */
export function dashboardHomeFor(adminRole: DashboardShellRole): string {
  return adminRole === "admin" ? "/leads" : "/";
}

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The sidebar item a path belongs to (its own href or one of the regrouped prefixes). */
export function activeNavKey(pathname: string): DashboardNavKey | null {
  const path = pathname.split(/[?#]/, 1)[0] || "/";
  let best: { key: DashboardNavKey; length: number } | null = null;
  for (const item of dashboardNavItems) {
    for (const prefix of [item.href, ...item.activeFor]) {
      if (!isActivePath(path, prefix)) continue;
      const length = prefix === "/" ? 1 : prefix.length;
      if (!best || length > best.length) best = { key: item.key, length };
    }
  }
  return best?.key ?? null;
}

function titleFromLastSegment(pathname: string): string {
  const segment = pathname.split("/").filter(Boolean).pop();
  if (!segment) {
    return "Today";
  }

  return segment
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function pageTitleForPath(pathname: string): string {
  const path = pathname.split(/[?#]/, 1)[0] || "/";
  if (path === "/") {
    return "Today";
  }

  const titles = new Map<string, string>();
  for (const item of dashboardNavItems) {
    titles.set(item.href, item.label);
  }
  for (const extra of extraPageTitles) {
    titles.set(extra.href, extra.title);
  }

  let bestHref = "";
  let bestTitle = "";
  for (const [href, title] of titles) {
    if (href === "/") {
      continue;
    }
    if (path === href || path.startsWith(`${href}/`)) {
      if (href.length > bestHref.length) {
        bestHref = href;
        bestTitle = title;
      }
    }
  }

  return bestTitle || titleFromLastSegment(path);
}

export type SidebarBadgeCounts = Partial<Record<NonNullable<DashboardNavItem["badge"]>, number | null>>;

function NavLink({ item, active, badge, onNavigate }: { item: DashboardNavItem; active: boolean; badge: number | null | undefined; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <Link href={item.href} className="crm-nav__item" aria-current={active ? "page" : undefined} onClick={onNavigate} data-nav={item.key} title={item.label}>
      <Icon aria-hidden="true" />
      <span className="crm-nav__label">{item.label}</span>
      {badge ? (
        <span className="crm-nav__badge" aria-label={`${badge} waiting`}>
          {badge}
        </span>
      ) : null}
    </Link>
  );
}

export function DashboardNav({
  adminRole,
  badges = {},
  onNavigate,
}: {
  adminRole: DashboardShellRole;
  badges?: SidebarBadgeCounts;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const items = visibleDashboardNav(adminRole);
  const active = activeNavKey(pathname);

  return (
    <nav aria-label="Dashboard" className="crm-nav">
      {items.map((item, index) => (
        <Fragment key={item.key}>
          {item.group === "workspace" && items[index - 1]?.group !== "workspace" ? (
            <div className="crm-nav__group" aria-hidden="true">
              Workspace
            </div>
          ) : null}
          <NavLink item={item} active={item.key === active} badge={item.badge ? badges[item.badge] : null} onNavigate={onNavigate} />
        </Fragment>
      ))}
    </nav>
  );
}

/** The phone-width bottom bar: the same items, only Bookings shows work to finish. */
export function DashboardMobileBar({ adminRole, badges = {} }: { adminRole: DashboardShellRole; badges?: SidebarBadgeCounts }) {
  const pathname = usePathname();
  const items = visibleDashboardNav(adminRole);
  const active = activeNavKey(pathname);
  const bar=useRef<HTMLElement>(null);
  useEffect(()=>{
    const selected=bar.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if(selected && bar.current)bar.current.scrollLeft=selected.offsetLeft-(bar.current.clientWidth-selected.offsetWidth)/2;
  },[active]);
  return (
    <nav aria-label="Dashboard" ref={bar} className="crm-mobilebar">
      {items.map((item) => {
        const Icon = item.icon;
        const badge = item.badge ? badges[item.badge] : null;
        return (
          <Link key={item.key} href={item.href} className="crm-mobilebar__item" aria-current={item.key === active ? "page" : undefined} data-nav={item.key}>
            <Icon aria-hidden="true" />
            <span>{item.label}</span>
            {badge ? <span className="crm-nav__badge">{badge}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
