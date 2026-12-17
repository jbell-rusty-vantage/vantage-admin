"use client";
/**
 * Bookings → To finish (doc 06): the open booking cases as compact cards, the finish sheet opened by `?case=<id>`,
 * and "Finished today" folded below. URL contract: `case` opens a sheet; `tab=existing` shows existing-booking
 * reviews. The default is New bookings. The list pages itself across both groups.
 */
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useInfiniteQuery, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchAdminDetail, type AdminRecord } from "@/lib/api/admin";
import { CircleCheck, ClipboardList, RefreshCw } from "lucide-react";
import { RecordList, useInfiniteScroll, useUrlState } from "@/components/records";
import { formatRelative } from "@/components/ui/crm/format";
import { DensityToggle, IconBadge, Notice, PageHeader, ReadFailure, Tabs, useDensity } from "@/components/ui/crm/primitives";
import {
  finishedToday,
  bookingsForTab,
  type ToFinishTab,
  TO_FINISH_OPEN_FILTERS,
  TO_FINISH_RESOLVED_FILTERS,
} from "@/lib/api/bookingsToFinish";
import { fetchGranotLifecycleCases, fetchGranotLifecycleHealth, type GranotLifecycleCaseListItem } from "@/lib/api/granotLifecycle";
import { invalidateGranotLifecycleCommandViews } from "@/lib/query/granotLifecycle";
import { queryKeys } from "@/lib/query/keys";
import { type UrlStateUpdate } from "@/lib/api/url-state-update";
import { FinishBookingSheet } from "./finish-booking-sheet";
import { ToFinishCard } from "./to-finish-card";
import { ToFinishRow, ToFinishRowHeader } from "./to-finish-row";
import { TO_FINISH_COPY as COPY } from "./to-finish-copy";

type ToFinishUrlPatch = { case?: string | null; tab?: ToFinishTab };
const toUpdate = (patch: ToFinishUrlPatch): UrlStateUpdate => ({
  ...(patch.case !== undefined ? { case: patch.case } : {}),
  ...(patch.tab !== undefined ? { tab: patch.tab === "existing" ? "existing" : null } : {}),
});

/** The `case` query key: the booking to finish whose sheet is open, if any. */
export function parseToFinishUrl(searchParams: { get(name: string): string | null } | null | undefined): { caseId: string | null; tab: ToFinishTab } {
  const value = searchParams?.get("case")?.trim();
  return { caseId: value ? value : null, tab: searchParams?.get("tab") === "existing" ? "existing" : "new" };
}

export function ToFinishPage() {
  const searchParams = useSearchParams();
  const { caseId, tab } = useMemo(() => parseToFinishUrl(searchParams), [searchParams]);
  const update = useUrlState<ToFinishUrlPatch>(toUpdate);
  const queryClient = useQueryClient();
  const [density, setDensity] = useDensity(COPY.density, "compact");

  // No action on the card (2026-10-06): one panel open at a time; the closed job is said in a notice above the list.
  const [noActionCaseId, setNoActionCaseId] = useState<string | null>(null);
  const [closedNotice, setClosedNotice] = useState<string | null>(null);
  const health = useQuery({ queryKey: queryKeys.granotLifecycle.health(), queryFn: fetchGranotLifecycleHealth });
  const commandsEnabled = health.data?.flags.GRANOT_LIFECYCLE_BOOKING_COMMANDS_ENABLED === true;
  const invalidateCase = async (item: GranotLifecycleCaseListItem) => {
    await invalidateGranotLifecycleCommandViews(queryClient, { caseId: item.case_id, jobNo: item.normalized_job_no });
    await queryClient.invalidateQueries({ queryKey: queryKeys.dailyOperations.snapshot() });
  };

  const open = useInfiniteQuery({
    queryKey: queryKeys.granotLifecycle.cases({ ...TO_FINISH_OPEN_FILTERS, view: "to-finish" }),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => fetchGranotLifecycleCases({ ...TO_FINISH_OPEN_FILTERS, cursor: pageParam }),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });
  const items = useMemo(() => bookingsForTab(open.data?.pages.flatMap((page) => page.items) ?? [], tab), [open.data, tab]);
  const canFetchMore = Boolean(open.hasNextPage && !open.isFetchingNextPage && !open.isError);
  // Granot reviews compare Granot with the saved official booking: read each review's booking once (cached).
  const reviewBookingIds = tab === "existing" && density === "compact"
    ? items.map((item) => item.deterministic_booking.id).filter((id): id is string => Boolean(id))
    : [];
  const savedBookings = useQueries({
    queries: reviewBookingIds.map((id) => ({
      queryKey: queryKeys.details.resource("booked-leads", id),
      queryFn: () => fetchAdminDetail<AdminRecord>("booked-leads", id),
      staleTime: 60_000,
    })),
  });
  const savedById = new Map(
    reviewBookingIds.map((id, index) => {
      const record = savedBookings[index]?.data;
      const binder = Number(record?.total_binder_amount);
      const deposit = Number(record?.deposit_amount);
      return [id, record && Number.isFinite(binder) && Number.isFinite(deposit) ? { binder, deposit } : null] as const;
    }),
  );
  const sentinelRef = useInfiniteScroll({
    canFetchMore,
    fetchMore: () => {
      void open.fetchNextPage();
    },
    visibleCount: items.length,
  });

  return (
    <div className="crm-page" style={{ padding: 0 }} data-testid="to-finish-page">
      <PageHeader
        title={COPY.title}
        subtitle={COPY.subtitle}
        help={COPY.help}
        right={
          <>
            <DensityToggle value={density} onChange={setDensity} />
            <button type="button" className="crm-button crm-button--quiet" disabled={open.isFetching} onClick={() => void open.refetch()}>
              <RefreshCw aria-hidden="true" width={16} height={16} />
              {open.isFetching && !open.isFetchingNextPage ? COPY.refreshing : COPY.refresh}
            </button>
          </>
        }
      />

      <Tabs<ToFinishTab>
        label={COPY.tabsLabel}
        value={tab}
        tabs={[
          { value: "new", label: COPY.newTab, icon: ClipboardList },
          { value: "existing", label: COPY.existingTab, icon: RefreshCw },
        ]}
        onChange={(next) => {
          setNoActionCaseId(null);
          update({ tab: next, case: null });
        }}
      />
      <p className="crm-subtitle" role="status" data-testid="to-finish-tab-hint">
        {tab === "existing" ? COPY.existingHint : COPY.newHint}
      </p>

      {closedNotice ? (
        <Notice icon={CircleCheck} tone="green" title={closedNotice} testId="to-finish-closed-notice">
          <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={() => setClosedNotice(null)}>
            {COPY.dismiss}
          </button>
        </Notice>
      ) : null}

      <RecordList<GranotLifecycleCaseListItem>
        items={items}
        keyOf={(item) => item.case_id}
        renderItem={(item) => {
          const props = {
            item,
            active: item.case_id === caseId,
            onOpen: (row: GranotLifecycleCaseListItem) => update({ case: row.case_id }),
            noActionOpen: item.case_id === noActionCaseId,
            commandsEnabled,
            onToggleNoAction: (row: GranotLifecycleCaseListItem) => setNoActionCaseId((current) => (current === row.case_id ? null : row.case_id)),
            onNoActionDone: (row: GranotLifecycleCaseListItem) => {
              setNoActionCaseId(null);
              setClosedNotice(COPY.noActionClosed(row.job_no));
            },
            invalidate: invalidateCase,
          };
          const bookingId = item.deterministic_booking.id;
          return density === "compact" ? <ToFinishRow {...props} saved={bookingId ? savedById.get(bookingId) : null} /> : <ToFinishCard {...props} />;
        }}
        rowHeader={<ToFinishRowHeader />}
        loading={open.isPending || (!open.isError && items.length === 0 && Boolean(open.hasNextPage))}
        error={open.error}
        onRetry={() => void open.refetch()}
        canFetchMore={canFetchMore}
        fetchingMore={open.isFetchingNextPage}
        sentinelRef={sentinelRef}
        density={density}
        copy={{
          loadFailed: COPY.loadFailed,
          loadMore: COPY.loadMore,
          allLoaded: tab === "existing" ? COPY.existingAllLoaded : COPY.allLoaded,
          empty: tab === "existing" ? COPY.existingEmpty : COPY.empty,
          emptyHint: tab === "existing" ? COPY.existingEmptyHint : COPY.emptyHint,
        }}
        emptyTestId="to-finish-empty"
        stackTestId="to-finish-stack"
      />

      <FinishedToday activeCaseId={caseId} onOpen={(id) => update({ case: id })} />

      {caseId ? <FinishBookingSheet key={caseId} caseId={caseId} onClose={() => update({ case: null })} /> : null}
    </div>
  );
}

function FinishedToday({ activeCaseId, onOpen }: { activeCaseId: string | null; onOpen: (caseId: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const resolved = useQuery({
    queryKey: queryKeys.granotLifecycle.cases({ ...TO_FINISH_RESOLVED_FILTERS, view: "to-finish-resolved" }),
    queryFn: () => fetchGranotLifecycleCases(TO_FINISH_RESOLVED_FILTERS),
  });
  const today = finishedToday(resolved.data?.items ?? []);
  return (
    <section className="tf-finished" data-testid="to-finish-finished-today">
      <button type="button" className="crm-button crm-button--quiet" style={{ minHeight: 44 }} aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
        {COPY.finishedToday(today.length)} {expanded ? "▴" : "▾"}
      </button>
      {expanded ? (
        <div className="crm-stack">
          {resolved.isError ? <ReadFailure what={COPY.finishedTodayFailed} error={resolved.error} onRetry={() => void resolved.refetch()} /> : null}
          {resolved.isSuccess && today.length === 0 ? <p className="crm-subtitle">{COPY.finishedTodayEmpty}</p> : null}
          {today.map((item) => (
            <article
              key={item.case_id}
              className="crm-card crm-record crm-card--clickable"
              data-testid="finished-today-card"
              tabIndex={0}
              data-selected={item.case_id === activeCaseId ? "true" : undefined}
              onClick={() => onOpen(item.case_id)}
              onKeyDown={(event) => {
                if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault();
                  onOpen(item.case_id);
                }
              }}
            >
              <IconBadge icon={CircleCheck} tone="green" />
              <div className="crm-record__body">
                <div className="crm-record__line crm-record__line--top">
                  <span className="crm-record__name">{item.job_no}</span>
                  <span>{item.customer_label}</span>
                  <span className="crm-record__source">{item.source.label ?? ""}</span>
                </div>
                <div className="crm-record__line">{item.resolved_at ? `Finished ${formatRelative(item.resolved_at)}` : null}</div>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
