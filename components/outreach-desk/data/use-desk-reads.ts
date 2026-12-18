"use client";
/**
 * Desk reads (TanStack Query) over the browser BFF. The server's DTO is the authority: these hooks only fetch,
 * validate and cache. Error rules from the server handoff:
 * - a 403/404 on a Lead clears it from every cached read (`clearSubject`) and the caller drops the selection;
 * - 409 `CURSOR_EXPIRED` drops the cursor and reloads page one;
 * - a 503 is "unavailable", never "empty"; no 4xx or 503 is retried.
 */
import { useEffect } from "react";
import { useInfiniteQuery, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import {
  isSalesOutreachApiError,
  salesOutreachCapabilitiesSchema,
  salesOutreachDetailSchema,
  salesOutreachPaths,
  salesOutreachQueueSchema,
  salesOutreachRead,
  salesOutreachRepDaysSchema,
  salesOutreachRepMetricsSchema,
  salesOutreachTeamSchema,
  salesOutreachPerformanceSchema,
  type SalesOutreachQueueRequest,
} from "@/lib/api/salesOutreach";
import { outreachKeys } from "@/lib/query/salesOutreach";
import { useDeskPollInterval } from "./use-desk-live";

/**
 * Retry only transient failures (network, 5xx other than 503), at most twice. A body the mirror can't read is a
 * `READ_SHAPE_MISMATCH` with the response's 2xx status, so it is not retried: the view says so at once.
 */
export function retryDeskRead(failureCount: number, error: unknown): boolean {
  if (isSalesOutreachApiError(error) && (error.status < 500 || error.status === 503)) return false;
  return failureCount < 2;
}

export function useCapabilities() {
  const poll = useDeskPollInterval();
  return useQuery({
    queryKey: outreachKeys.capabilities(),
    queryFn: ({ signal }) => salesOutreachRead(salesOutreachPaths.capabilities(), salesOutreachCapabilitiesSchema, signal),
    retry: retryDeskRead,
    refetchInterval: poll,
    staleTime: 15_000,
  });
}

/** Hide a refused read immediately and discard its retained success. A later transient failure must
 * not restore revoked phone actions or amounts. Keep the observer and refusal for normal retry. */
function useRevokedRead(key: QueryKey, error: unknown) {
  const client = useQueryClient();
  const revoked = isSalesOutreachApiError(error) && error.revokesAccess;
  useEffect(() => {
    if (!revoked) return;
    const cached = client.getQueryCache().find({ queryKey: key, exact: true });
    if (cached && cached.state.error === error && cached.state.data !== undefined) {
      cached.setState({ data: undefined, dataUpdatedAt: 0 });
    }
  }, [client, key, error, revoked]);
  return revoked;
}

function useReadable<T extends { error: unknown; data: unknown }>(key: QueryKey, query: T) {
  return useRevokedRead(key, query.error) ? { ...query, data: undefined } : query;
}

export function useTeam(businessDay: string | null, enabled: boolean) {
  const poll = useDeskPollInterval();
  const queryKey = outreachKeys.team(businessDay);
  return useReadable(queryKey, useQuery({
    queryKey,
    queryFn: ({ signal }) => salesOutreachRead(salesOutreachPaths.team(businessDay ? { business_day: businessDay } : {}), salesOutreachTeamSchema, signal),
    enabled,
    retry: retryDeskRead,
    refetchInterval: poll,
  }));
}

export function useRepDays(businessDay: string | null, agentId: string | null, enabled: boolean) {
  const poll = useDeskPollInterval();
  const queryKey = outreachKeys.repDays(businessDay, agentId);
  return useReadable(queryKey, useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      salesOutreachRead(
        salesOutreachPaths.repDays({ ...(businessDay ? { business_day: businessDay } : {}), ...(agentId ? { agent_id: agentId } : {}) }),
        salesOutreachRepDaysSchema,
        signal,
      ),
    enabled,
    retry: retryDeskRead,
    refetchInterval: poll,
  }));
}

/**
 * The scoped queue, one server page at a time (`next_cursor`). Filters and sort are applied by the server before
 * paging; the browser never re-sorts. A filter change is a new key, so paging restarts.
 */
export function useQueue(request: Omit<SalesOutreachQueueRequest, "cursor">, enabled: boolean) {
  const poll = useDeskPollInterval();
  const queryClient = useQueryClient();
  const key = outreachKeys.queue(request);
  const query = useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) => {
      try {
        return await salesOutreachRead(salesOutreachPaths.queue({ ...request, cursor: pageParam }), salesOutreachQueueSchema, signal);
      } catch (error) {
        if (pageParam && isSalesOutreachApiError(error) && error.code === "CURSOR_EXPIRED") {
          // The list changed under the cursor: drop it and reload page one.
          queueMicrotask(() => void queryClient.resetQueries({ queryKey: key as QueryKey, exact: true }));
        }
        throw error;
      }
    },
    getNextPageParam: (last) => (last.has_more && last.next_cursor ? last.next_cursor : undefined),
    enabled,
    retry: retryDeskRead,
    refetchInterval: poll,
  });
  const revoked = useRevokedRead(key, query.error);
  const pages = revoked || !enabled ? [] : query.data?.pages ?? [];
  return {
    query,
    revoked,
    first: pages[0] ?? null,
    rows: pages.flatMap((page) => page.rows),
  };
}

export function useDetail(subjectId: string | null) {
  const poll = useDeskPollInterval();
  return useQuery({
    queryKey: subjectId ? outreachKeys.detail(subjectId) : [...outreachKeys.detailAll(), "none"],
    queryFn: ({ signal }) => salesOutreachRead(salesOutreachPaths.detail(subjectId as string), salesOutreachDetailSchema, signal),
    enabled: Boolean(subjectId),
    retry: retryDeskRead,
    refetchInterval: poll,
  });
}


/** Always current money, independent of the historical goal day or queue filters. Never reuse another rep's data. */
export function useRepMetrics(agentId: string | null, enabled: boolean) {
  const poll = useDeskPollInterval();
  const queryKey = outreachKeys.repMetrics(agentId);
  return useReadable(queryKey, useQuery({
    queryKey,
    queryFn: ({ signal }) => salesOutreachRead(salesOutreachPaths.repMetrics(agentId ? { agent_id: agentId } : {}), salesOutreachRepMetricsSchema, signal),
    enabled, retry: retryDeskRead, refetchInterval: poll,
  }));
}

/** Each calendar week has its own entry; never display a previous week's rows while another loads. */
export function usePerformance(weekStart: string) {
  const poll = useDeskPollInterval();
  const queryKey = outreachKeys.performance(weekStart);
  return useReadable(queryKey, useQuery({
    queryKey,
    queryFn: ({ signal }) => salesOutreachRead(salesOutreachPaths.performance(weekStart), salesOutreachPerformanceSchema, signal),
    retry: retryDeskRead, refetchInterval: poll,
  }));
}
