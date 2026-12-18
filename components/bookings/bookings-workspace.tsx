"use client";

import { ConnectBookingEntry } from "@/components/manual/connect-booking-entry";
import { icons } from "@/components/ui/crm/icons";
import { SheetWriteReceipt } from "@/components/records/sheet-write-receipt";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { bookingPageHref } from "@/components/operational/record-href";
import { listQuery, tabFromPanel } from "@/components/records/record-nav";
import { rememberListScroll, useRestoreListScroll } from "@/components/records/list-scroll";
import { useBookingPipeline } from "./use-booking-pipeline";
import { Ban, HandCoins, Plus } from "lucide-react";
import { useDashboardRole } from "@/components/layout/dashboard-role-context";
import { DeleteConfirmationDialog } from "@/components/operational/operational-actions";
import { SheetContainsPanel } from "@/components/operational/sheet-contains-panel";
import { formatCount, formatMoney } from "@/components/ui/crm/format";
import {
  ActiveFilterChips,
  MoreFiltersCard,
  MoreFiltersChip,
  RecordList,
  SearchRow,
  SelectBar,
  useInfiniteScroll,
  useSheetVerify,
  useUrlState,
  VerifyToggleButton,
} from "@/components/records";
import { CrmSelect, DensityToggle, Notice, PageHeader, Segmented, SummaryCard, useDensity } from "@/components/ui/crm/primitives";
import { getRecordId, type AdminRecord } from "@/lib/api/admin";
import {
  type BookingBinder,
  type BookingSort,
  type BookingStatus,
  type BookingType,
} from "@/lib/api/bookings";
import { useFacetOptions } from "@/lib/api/facets";
import { LOCAL_TYPE_OPTIONS } from "@/lib/constants/domain";
import { BookingCard } from "./booking-card";
import { BookingRow, BookingRowHeader } from "./booking-row";
import { BOOKINGS_COPY } from "./bookings-copy";
import { activeBookingFilters, bookingsUrlUpdate, CLEAR_ALL, parseBookingsUrl, type BookingsUrlState } from "./bookings-url";
import { useRecordDelete } from "./use-record-delete";

/** An option list that always contains the current value, so a URL-held value outside the roster still shows. */
function withCurrent(options: readonly { value: string; label: string }[], current: string | null, anyLabel: string) {
  const list = [{ value: "", label: anyLabel }, ...options.map((option) => ({ value: option.value, label: option.label }))];
  if (current && !list.some((option) => option.value === current)) list.push({ value: current, label: current });
  return list;
}

export const bookingSummaryMoney = (value: number | null) => value === null ? "—" : formatMoney(value);

export function BookingsWorkspace() {
  const copy = BOOKINGS_COPY;
  const searchParams = useSearchParams();
  const facets = useFacetOptions();
  const role = useDashboardRole();
  const isOwner = role === "owner";
  // Harbor Blue: compact rows that open the full booking are the default; cards stay one toggle away.
  const [density, setDensity] = useDensity(copy.density, "compact");

  const state = useMemo(() => parseBookingsUrl(searchParams), [searchParams]);
  const update = useUrlState<Partial<BookingsUrlState>>(bookingsUrlUpdate);

  // ---- The list ---------------------------------------------------------------------------------------------
  const pipeline = useBookingPipeline(state);
  const { query, items, totals } = pipeline;

  const canFetchMore = Boolean(query.hasNextPage && !query.isFetchingNextPage);
  const sentinelRef = useInfiniteScroll({
    canFetchMore,
    fetchMore: () => {
      void query.fetchNextPage();
    },
    visibleCount: items.length,
  });
  const isRefreshing = query.isPlaceholderData && query.isFetching;

  // ---- A booking opens its own page (Owner, December 17); old drawer links (`?record=`) redirect there -------
  const router = useRouter();
  const listSearch = listQuery(searchParams ?? new URLSearchParams());
  useEffect(() => {
    if (state.record) router.replace(bookingPageHref(state.record, state.connect ? listSearch + (listSearch ? "&" : "?") + "connect=1" : listSearch, state.connect ? "overview" : tabFromPanel(state.panel)));
  }, [state.record, state.panel, state.connect, listSearch, router]);
  useRestoreListScroll(`/bookings${listSearch}`, items.length > 0);
  const openBooking = (item: AdminRecord, panel?: string) => {
    rememberListScroll(`/bookings${listSearch}`);
    const params = new URLSearchParams(listSearch);
    if (panel === "connect") params.set("connect", "1");
    router.push(bookingPageHref(getRecordId(item), params.toString(), tabFromPanel(panel)));
  };

  const remove = useRecordDelete({ onDeleted: () => undefined });

  // ---- Verify in Master Sheet -------------------------------------------------------------------------------
  const verify = useSheetVerify({ modelFor: () => "BookedLead" });
  const visibleIds = items.map((item) => getRecordId(item));

  // ---- Filter row -------------------------------------------------------------------------------------------
  const [moreOpen, setMoreOpen] = useState(false);
  const sourceLabelByValue = new Map(facets.bookingSourceOptions.map((option) => [option.value, option.label]));
  const chips = activeBookingFilters(state, {
    source: (value) => sourceLabelByValue.get(value),
    local: (value) => LOCAL_TYPE_OPTIONS.find((option) => option.value === value)?.label,
  });
  const hasFilters = chips.length > 0 || Boolean(state.q);
  const clearAll = () => update(CLEAR_ALL);


  return (
    <div className="crm-page record-list" style={{ padding: 0 }} data-testid="bookings-workspace">
      {isOwner && searchParams.get("connect") === "1" && !state.record && <ConnectBookingEntry />}
      {isOwner && searchParams.get("pending") === "1" && <p role="status">The reconciliation workbench is closed. Pending cases and their write locks remain in place for follow-up.</p>}
      <PageHeader
        title={copy.title}
        help={copy.help}
        right={
          <>
            {role === "admin" && <Link href="/bookings/sheet-queue" className="crm-link">Sheet queue</Link>}
            {isOwner ? <VerifyToggleButton verify={verify} /> : null}
            <Link href="/bookings/precise" className="crm-link">Precise Booking Form</Link>
            <Link href="/employee-booking" className="crm-link" prefetch={false}>Employee Booking Form</Link>
            <Link href="/bookings/new" className="crm-button crm-button--primary">
              <Plus aria-hidden="true" width={16} height={16} />
              {copy.newBooking}
            </Link>
          </>
        }
      />

      <div className="record-controls">
        <SearchRow<BookingSort>
          q={state.q}
          onSearch={(q) => update({ q }, { replace: true })}
          placeholder={copy.searchPlaceholder}
          refreshing={isRefreshing}
          sort={state.sort}
          sortOptions={copy.sortOptions}
          onSort={(sort) => update({ sort })}
        >
          <DensityToggle value={density} onChange={setDensity} />
        </SearchRow>

        <div className="crm-toolbar">
          <Segmented<BookingStatus> label={copy.statusLabel} value={state.status} options={copy.statusOptions} onChange={(status) => update({ status })} />
          <CrmSelect
            label={copy.sourceLabel}
            value={state.source ?? ""}
            options={withCurrent(facets.bookingSourceOptions, state.source, copy.sourceAll)}
            active={Boolean(state.source)}
            onChange={(source) => update({ source: source || null })}
          />
          <CrmSelect
            label={copy.agentLabel}
            value={state.agent ?? ""}
            options={withCurrent(facets.agentOptions, state.agent, copy.agentAll)}
            active={Boolean(state.agent)}
            onChange={(agent) => update({ agent: agent || null })}
          />
          <MoreFiltersChip open={moreOpen} onToggle={() => setMoreOpen((open) => !open)} />
        </div>
      </div>

      {moreOpen ? (
        <MoreFiltersCard testId="bookings-more-filters">
          <label className="crm-toolbar">
            <span className="sr-only">{copy.dateFrom}</span>
            <input type="date" className="crm-input" aria-label={copy.dateFrom} value={state.from ?? ""} onChange={(event) => update({ from: event.target.value || null })} />
          </label>
          <label className="crm-toolbar">
            <span className="sr-only">{copy.dateTo}</span>
            <input type="date" className="crm-input" aria-label={copy.dateTo} value={state.to ?? ""} onChange={(event) => update({ to: event.target.value || null })} />
          </label>
          <CrmSelect
            label={copy.merchantLabel}
            value={state.merchant ?? ""}
            options={withCurrent(facets.merchantOptions, state.merchant, copy.merchantAll)}
            active={Boolean(state.merchant)}
            onChange={(merchant) => update({ merchant: merchant || null })}
          />
          <CrmSelect<BookingType>
            label={copy.typeLabel}
            value={state.type}
            options={copy.typeOptions}
            active={state.type !== "any"}
            onChange={(type) => update({ type })}
          />
          <CrmSelect
            label={copy.localLabel}
            value={state.local ?? ""}
            options={[{ value: "", label: copy.localAny }, ...LOCAL_TYPE_OPTIONS.map((option) => ({ value: option.value, label: option.label }))]}
            active={Boolean(state.local)}
            onChange={(local) => update({ local: local || null })}
          />
          <CrmSelect<BookingBinder>
            label={copy.binderLabel}
            value={state.binder}
            options={copy.binderOptions}
            active={state.binder !== "any"}
            onChange={(binder) => update({ binder })}
          />
        </MoreFiltersCard>
      ) : null}

      <ActiveFilterChips chips={chips} onRemove={(patch) => update(patch)} onClearAll={clearAll} testId="bookings-active-filters" />

      <div className="crm-summary-row">
        <SummaryCard
          icon={icons.bookings}
          tone="green"
          title={copy.summaryBookings}
          value={formatCount(totals.count)}
          testId="bookings-summary-total"
        />
        <SummaryCard
          icon={icons.finance}
          tone="blue"
          title={copy.summaryBinder}
          value={bookingSummaryMoney(totals.binder)}
          testId="bookings-summary-binder"
        />
        <SummaryCard
          icon={HandCoins}
          tone="blue"
          title={copy.summaryDeposits}
          value={bookingSummaryMoney(totals.deposit)}
          testId="bookings-summary-deposits"
        />
        <SummaryCard
          icon={icons.cancels}
          tone="red"
          title={copy.summaryCancelled}
          value={formatCount(totals.cancelled)}
          testId="bookings-summary-cancelled"
        />
        <small>{items.length} loaded</small>
      </div>

      {remove.message ? <Notice icon={Ban} title={remove.message} tone="green" /> : null}
      {remove.message && remove.sheetSync ? <SheetWriteReceipt save={remove.sheetSync} /> : null}

      <SelectBar verify={verify} visibleIds={visibleIds} testId="bookings-select-bar" />

      <RecordList<AdminRecord>
        items={items}
        keyOf={(item) => getRecordId(item)}
        loading={query.isLoading}
        error={query.isError ? query.error : null}
        onRetry={() => {
          void query.refetch();
        }}
        canFetchMore={canFetchMore}
        fetchingMore={query.isFetchingNextPage}
        sentinelRef={sentinelRef}
        density={density}
        copy={copy}
        emptyTestId="bookings-empty"
        stackTestId="bookings-stack"
        rowHeader={<BookingRowHeader selectMode={verify.selectMode} />}
        emptyActions={
          hasFilters ? (
            <button type="button" className="crm-button crm-button--quiet" onClick={clearAll}>
              {copy.clearAll}
            </button>
          ) : null
        }
        renderItem={(item) => {
          const id = getRecordId(item);
          if (density === "compact") {
            return (
              <BookingRow
                item={item}
                active={false}
                selectMode={verify.selectMode}
                selected={verify.selectedIds.has(id)}
                onToggleSelect={verify.toggleSelected}
                verdict={verify.verdicts.get(id) ?? null}
                onOpen={openBooking}
              />
            );
          }
          return (
            <BookingCard
              item={item}
              allowConnect={isOwner}
              active={false}
              selectMode={verify.selectMode}
              selected={verify.selectedIds.has(id)}
              onToggleSelect={verify.toggleSelected}
              verdict={verify.verdicts.get(id) ?? null}
              onOpen={openBooking}
            />
          );
        }}
      />


      <DeleteConfirmationDialog target={remove.target} pending={remove.pending} error={remove.error} onCancel={remove.cancel} onConfirm={remove.confirm} />

      <SheetContainsPanel open={verify.open} result={verify.result} error={verify.error} isChecking={verify.isVerifying} onClose={() => verify.setOpen(false)} />
    </div>
  );
}
