"use client";
/**
 * The Leads list as one pipeline: the form and call lists (paged, infinite), their k-way merge in the list's order,
 * the client narrowing (bad, unassigned) and the totals. The Leads workspace renders it; a lead's full page uses the
 * same pipeline with the same filters (and so the same cached pages) to step ← n / N → through the list, loading the
 * next page of whichever list runs out first when it crosses a page boundary.
 */
import { useMemo } from "react";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { fetchAdminList, type AdminRecord } from "@/lib/api/admin";
import { useFacetOptions } from "@/lib/api/facets";
import {
  effectiveLeadKinds,
  leadClientNarrowing,
  leadListFilters,
  mergeLeadPages,
  tagLeadItems,
  type LeadKind,
} from "@/lib/api/leads";
import { queryKeys } from "@/lib/query/keys";
import { isBadLead, isUnassigned } from "./lead-card-model";
import type { LeadsUrlState } from "./leads-url";

function useLeadList(kind: LeadKind, enabled: boolean, filters: ReturnType<typeof leadListFilters>) {
  const resource = kind === "form" ? "form-leads" : "call-leads";
  return useInfiniteQuery({
    queryKey: queryKeys.lists.resource(`leads-${kind}`, filters),
    enabled,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => fetchAdminList<AdminRecord>(resource, { ...filters, page: Number(pageParam) }),
    getNextPageParam: (lastPage) => (lastPage.has_next_page ? lastPage.page + 1 : undefined),
    // A filter or search change keeps the current cards on screen until the next list arrives (no skeleton flash).
    placeholderData: keepPreviousData,
  });
}

export function useLeadPipeline(state: LeadsUrlState) {
  const facets = useFacetOptions();
  const granularities = useMemo(() => facets.catalog?.source_granularities ?? [], [facets.catalog]);
  const feedChannel = state.feed ? (granularities.find((row) => row.granularity_key === state.feed)?.channel ?? null) : null;

  const kinds = effectiveLeadKinds(state, feedChannel);
  const formEnabled = kinds.includes("form");
  const callEnabled = kinds.includes("call");
  const formFilters = useMemo(() => leadListFilters(state, "form"), [state]);
  const callFilters = useMemo(() => leadListFilters(state, "call"), [state]);
  const formQuery = useLeadList("form", formEnabled, formFilters);
  const callQuery = useLeadList("call", callEnabled, callFilters);

  const formItems = useMemo(
    () => (formEnabled ? tagLeadItems(formQuery.data?.pages.flatMap((page) => page.items) ?? [], "form") : []),
    [formEnabled, formQuery.data],
  );
  const callItems = useMemo(
    () => (callEnabled ? tagLeadItems(callQuery.data?.pages.flatMap((page) => page.items) ?? [], "call") : []),
    [callEnabled, callQuery.data],
  );
  const formExhausted = !formEnabled || formQuery.isError || (formQuery.isSuccess && !formQuery.hasNextPage);
  const callExhausted = !callEnabled || callQuery.isError || (callQuery.isSuccess && !callQuery.hasNextPage);
  const merged = useMemo(
    () => mergeLeadPages(formItems, callItems, { sort: state.sort, formExhausted, callExhausted }),
    [formItems, callItems, state.sort, formExhausted, callExhausted],
  );
  const narrowing = leadClientNarrowing(state);
  const visibleItems = useMemo(
    () => merged.items.filter((item) => (!narrowing.bad || isBadLead(item)) && (!narrowing.unassigned || isUnassigned(item))),
    [merged.items, narrowing.bad, narrowing.unassigned],
  );

  const frontierQuery = merged.frontier === "form" ? formQuery : merged.frontier === "call" ? callQuery : null;
  const canFetchMore = Boolean(frontierQuery?.hasNextPage && !frontierQuery.isFetchingNextPage);
  const fetchMore = () => {
    void frontierQuery?.fetchNextPage();
  };

  const isLoading = (formEnabled && formQuery.isLoading) || (callEnabled && callQuery.isLoading);
  const isRefreshing =
    (formEnabled && formQuery.isPlaceholderData && formQuery.isFetching) || (callEnabled && callQuery.isPlaceholderData && callQuery.isFetching);
  const loadError = (formEnabled && formQuery.isError ? formQuery.error : null) ?? (callEnabled && callQuery.isError ? callQuery.error : null);

  const lastTotal = (query: typeof formQuery) => query.data?.pages[query.data.pages.length - 1]?.total;
  const formTotal = formEnabled ? lastTotal(formQuery) : 0;
  const callTotal = callEnabled ? lastTotal(callQuery) : 0;
  const totalsExact = !narrowing.bad && !narrowing.unassigned;
  const sumTotal = typeof formTotal === "number" && typeof callTotal === "number" ? formTotal + callTotal : null;

  return {
    facets,
    feedChannel,
    formEnabled,
    callEnabled,
    formQuery,
    callQuery,
    formItems,
    callItems,
    visibleItems,
    canFetchMore,
    /** More may follow the loaded items (a page is still to load, or loading). */
    hasMore: Boolean(frontierQuery?.hasNextPage),
    fetchMore,
    fetchingMore: Boolean(frontierQuery?.isFetchingNextPage),
    isLoading,
    isRefreshing,
    loadError,
    formTotal,
    callTotal,
    totalsExact,
    sumTotal,
    /** The exact list total for ← n / N →, when the server gave both totals and no client narrowing applies. */
    exactTotal: totalsExact ? sumTotal : null,
  };
}
