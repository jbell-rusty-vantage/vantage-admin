import { icons } from "@/components/ui/crm/icons";
import { CalendarClock, type LucideIcon } from "lucide-react";

/**
 * Today (`/`). Owner: Pulse · Finance · Systems · Websites (approved second revision, December 17, 2026). Manager:
 * the shared Operations board only, with no financial or infrastructure data. Admin has no Today and lands on Leads.
 */
export type TodayTab = "pulse" | "finance" | "systems" | "websites" | "operations";
export type TodayRole = "owner" | "admin" | "manager" | null;

export const TODAY_TABS: readonly { value: TodayTab; label: string; icon: LucideIcon }[] = [
  { value: "pulse", label: "Pulse", icon: icons.pulse },
  { value: "finance", label: "Finance", icon: icons.finance },
  { value: "systems", label: "Systems", icon: icons.systems },
  { value: "websites", label: "Websites", icon: icons.websites },
];

const OPERATIONS_TAB = { value: "operations" as const, label: "Operations", icon: CalendarClock };
const OWNER_TABS: readonly TodayTab[] = ["pulse", "finance", "systems", "websites"];

/** The tab a URL means for a role: a manager only has Operations; an Owner's unknown value is Pulse. */
export function parseTodayTab(value: string | null | undefined, role: TodayRole): TodayTab {
  if (role === "manager") return "operations";
  if (value === "money") return "finance";
  return OWNER_TABS.find((tab) => tab === value) ?? "pulse";
}

/** The tabs a role can open. Admin has no Today. */
export function todayTabsFor(role: TodayRole): readonly (typeof TODAY_TABS)[number][] {
  if (role === "owner") return TODAY_TABS;
  if (role === "manager") return [OPERATIONS_TAB];
  return [];
}

export function todayTabHref(tab: TodayTab): string {
  return tab === "pulse" ? "/" : `/?tab=${tab}`;
}

/** Old Operations lanes and where their work lives now (an Owner's old `?tab=operations` links). */
const LANE_QUEUES: Record<string, string> = {
  lead: "/leads",
  booking: "/bookings",
  cancellation: "/bookings/cancellations",
  granot: "/intakes",
  sheet_sync: "/bookings/sheet-queue",
  exception: "/systems",
};

/**
 * Where an Owner's legacy Today link should go instead, or null to stay: Money → Finance, Team → the Sales reps
 * section on Pulse (the Desk holds the rest), Operations → the matching queue (Pulse when there is none).
 */
export function legacyOwnerTodayRedirect(search: URLSearchParams, role: TodayRole): string | null {
  if (role !== "owner") return null;
  const tab = search.get("tab");
  if (tab === "money") return "/?tab=finance";
  if (tab === "team") return "/#sales-reps";
  if (tab === "operations") return LANE_QUEUES[search.get("lane") ?? ""] ?? "/";
  return null;
}

/** Admin has no Today; it lands on Leads. */
export const TODAY_ADMIN_REDIRECT = "/leads";
