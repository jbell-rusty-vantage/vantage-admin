"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDashboardRole } from "@/components/layout/dashboard-role-context";
import { fetchBookingCompare, fetchBookingConflicts, runBookingCompare, type BookingConflict, type ConflictState } from "@/lib/api/bookingConflicts";
import { queryKeys } from "@/lib/query/keys";

const STALE_MS = 60_000;

export function useBookingConflicts(state: ConflictState = "open", enabled = true) {
  return useQuery({ queryKey: queryKeys.bookingConflicts.list(state), queryFn: () => fetchBookingConflicts(state), staleTime: STALE_MS, enabled });
}

/** The open count for the tab. It shows once the list has been read; the tab never fetches the whole list for a number. */
export function useOpenConflictCount(): number | null {
  const query = useQuery({ queryKey: queryKeys.bookingConflicts.list("open"), queryFn: () => fetchBookingConflicts("open"), enabled: false });
  return query.data?.counts.by_state.open || null;
}

export function useConflictCheck() {
  const queryClient = useQueryClient();
  const overview = useQuery({ queryKey: queryKeys.bookingConflicts.check(), queryFn: fetchBookingCompare, staleTime: STALE_MS });
  const run = useMutation({
    mutationFn: runBookingCompare,
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.bookingConflicts.all }),
  });
  return { overview, run };
}

/** The open conflict a prefilled form was opened from (`?conflict=<id>`), or null when it is gone. Owner only. */
export function useOpenConflict(id: string | null): { conflict: BookingConflict | null; loading: boolean; error: unknown } {
  const owner = useDashboardRole() === "owner";
  const query = useBookingConflicts("open", owner && Boolean(id));
  return {
    conflict: (id && query.data?.items.find((c) => c._id === id)) || null,
    loading: owner && Boolean(id) && query.isLoading,
    error: query.isError ? query.error : null,
  };
}
