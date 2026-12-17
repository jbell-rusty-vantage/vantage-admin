"use client";
/**
 * The Bookings list as one pipeline (paged, infinite, with the totals of page 1). The Bookings workspace renders it;
 * a booking's full page uses the same pipeline with the same filters (and so the same cached pages) to step
 * ← n / N → through the list, loading the next page when it crosses a page boundary.
 */
import { useMemo } from "react";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { fetchAdminList, type AdminRecord } from "@/lib/api/admin";
import { bookingListFilters, readListTotals, type BookingFilterState } from "@/lib/api/bookings";
import { queryKeys } from "@/lib/query/keys";

export function useBookingPipeline(state: BookingFilterState) {
  const filters = useMemo(() => bookingListFilters(state), [state]);
  const query = useInfiniteQuery({
    queryKey: queryKeys.lists.resource("bookings-workspace", filters),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      fetchAdminList<AdminRecord>("booked-leads", {
        ...filters,
        page: pageParam,
        include_totals: pageParam === 1 ? true : undefined,
      }),
    getNextPageParam: (lastPage) => (lastPage.has_next_page ? lastPage.page + 1 : undefined),
    // A filter or search change keeps the current cards on screen until the next list arrives (no skeleton flash).
    placeholderData: keepPreviousData,
  });
  const items = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data]);
  const firstPage = query.data?.pages[0];
  return {
    query,
    items,
    totals: readListTotals(firstPage),
    canFetchMore: Boolean(query.hasNextPage && !query.isFetchingNextPage),
    hasMore: Boolean(query.hasNextPage),
    fetchingMore: query.isFetchingNextPage,
    fetchMore: () => {
      void query.fetchNextPage();
    },
    /** The exact list total for ← n / N → when the server gave it. */
    exactTotal: typeof firstPage?.total === "number" ? firstPage.total : null,
  };
}
