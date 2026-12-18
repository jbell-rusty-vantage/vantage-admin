"use client";
/**
 * Bookings tabs (doc 01): To finish · All bookings · Cancellations · Reconciliation · Sheet queue (read only). The Precise Booking Form is the New booking button on All bookings.
 * To finish and Reconciliation are Owner-only (the booking intakes and the reconciliation workbench).
 */
import type { LucideIcon } from "lucide-react";
import { icons } from "@/components/ui/crm/icons";
import { usePathname } from "next/navigation";
import { useDashboardRole } from "@/components/layout/dashboard-role-context";
import { useToFinishCount } from "@/components/layout/use-sidebar-badges";
import { Tabs } from "@/components/ui/crm";

type BookingsTab = {
  icon: LucideIcon;
  href: string;
  label: string;
  ownerOnly?: boolean;
};

const tabs: BookingsTab[] = [
  { icon: icons.finish, href: "/intakes", label: "To finish", ownerOnly: true },
  { icon: icons.bookings, href: "/bookings", label: "All bookings" },
  { icon: icons.cancels, href: "/bookings/cancellations", label: "Cancellations" },
  { icon: icons.timeline, href: "/bookings/reconciliation", label: "Reconciliation", ownerOnly: true },
  { icon: icons.source, href: "/bookings/sheet-queue", label: "Sheet queue" },
];

const tabHrefs = tabs.map((tab) => tab.href);

export function isBookingsTabActive(pathname: string, href: string): boolean {
  const matches = (tabHref: string) =>
    pathname === tabHref || pathname.startsWith(`${tabHref}/`);

  if (!matches(href)) {
    return false;
  }

  return !tabHrefs.some(
    (other) =>
      other !== href &&
      other.startsWith(`${href}/`) &&
      matches(other),
  );
}

export function BookingsSubnav() {
  const pathname = usePathname();
  const role = useDashboardRole();
  const toFinishCount = useToFinishCount(role === "owner");
  const visible = tabs.filter((tab) => role === "owner" || !tab.ownerOnly);
  const active = visible.find((tab) => isBookingsTabActive(pathname, tab.href))?.href ?? "/bookings";

  return (
    <Tabs<string>
      label="Bookings navigation"
      value={active}
      hrefFor={(href) => href}
      tabs={visible.map((tab) => ({ value: tab.href, icon: tab.icon, label: tab.label, badge: tab.href === "/intakes" ? toFinishCount : null }))}
    />
  );
}
