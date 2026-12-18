"use client";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import { newBookingCount } from "@/lib/api/bookingsToFinish";
import { fetchGranotLifecycleHealth } from "@/lib/api/granotLifecycle";
import type { DashboardShellRole, SidebarBadgeCounts } from "./dashboard-nav";

const SNAPSHOT_RESYNC_MS = 5 * 60_000;

export function useToFinishCount(owner: boolean) {
  return useQuery({
    queryKey: queryKeys.granotLifecycle.health(),
    queryFn: fetchGranotLifecycleHealth,
    enabled: owner,
    select: (health) => newBookingCount(health.open_cases),
    staleTime: SNAPSHOT_RESYNC_MS,
    refetchInterval: SNAPSHOT_RESYNC_MS,
  }).data;
}

export function sidebarBadgeCounts(toFinish: number | undefined): SidebarBadgeCounts {
  return { bookings: toFinish && toFinish > 0 ? toFinish : null };
}

export function useSidebarBadges(adminRole: DashboardShellRole): SidebarBadgeCounts {
  const owner = adminRole === "owner";
  const count = useToFinishCount(owner);
  return owner ? sidebarBadgeCounts(count) : {};
}
