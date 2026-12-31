"use client";
/**
 * A booking's full page (Linked Leads and Bookings mockup; Owner, December 17): ← Back to Bookings and ← n / N →
 * through the Bookings list it came from, the customer with Active or Cancelled, a copyable Job #, then Overview
 * (booking, sales, cancellation, sheet evidence, the linked lead or Connect a lead, Record cancellation, Sheet
 * queue), Job timeline, Source & IDs, and Edit where the record panel allowed editing (delete is the Owner's).
 */
import { salesIntelligenceReturnHref } from "@/components/sales-intelligence/lib/official-record";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban } from "lucide-react";
import { useDashboardRole } from "@/components/layout/dashboard-role-context";
import { reasonLabel } from "@/components/cancellations/cancellations-copy";
import { operationalConfigs, withFacetOptions } from "@/components/operational/operational-configs";
import { DeleteConfirmationDialog } from "@/components/operational/operational-actions";
import { EditForm, SourceTab } from "@/components/operational/operational-detail-panel";
import { productionDeleteLabel } from "@/components/operational/operational-copy";
import { hasAttachedCancellation, stringValue } from "@/components/operational/operational-helpers";
import { bookingPageHref, BOOKINGS_PATH, leadHref, recordHref } from "@/components/operational/record-href";
import { listQuery, recordStep } from "@/components/records/record-nav";
import { RecordBox, RecordLine, RecordPageFrame, type RecordTab } from "@/components/records/record-page";
import { SheetWriteReceipt } from "@/components/records/sheet-write-receipt";
import { Notice, Pill, ReadFailure, SkeletonLine } from "@/components/ui/crm/primitives";
import { fetchAdminDetail, getRecordId, type AdminRecord } from "@/lib/api/admin";
import { useFacetOptions } from "@/lib/api/facets";
import { fetchJobNumberTimeline } from "@/lib/api/jobNumberTimeline";
import { queryKeys } from "@/lib/query/keys";
import { RecordTimeline } from "@/components/records/record-timeline";
import { LeadSheetProof } from "@/components/leads/lead-record-page";
import { ConflictFixCard, ConflictUnavailable } from "./conflicts/conflict-fix-card";
import { CONFLICTS_COPY } from "./conflicts/conflicts-copy";
import { CONFLICTS_PATH } from "./conflicts/conflicts-model";
import { useOpenConflict } from "./conflicts/use-booking-conflicts";
import { BookingStoredLeadSection } from "./booking-stored-lead-section";
import {
  agentShares,
  bookDateText,
  bookingCancellation,
  bookingName,
  bookingRefund,
  bookingSourceText,
  bookingStatus,
  canRecordCancellation,
  cancellationIdOf,
  isCancelledBooking,
  moneyText,
  recordCancellationHref,
  storedLead,
} from "./booking-card-model";
import { parseBookingsUrl } from "./bookings-url";
import { useBookingPipeline } from "./use-booking-pipeline";
import { useRecordDelete } from "./use-record-delete";

export type BookingRecordTabKey = "overview" | "timeline" | "source" | "edit";

export const BOOKING_RECORD_COPY = {
  back: "Back to Bookings",
  overview: "Overview",
  timeline: "Job timeline",
  source: "Source & IDs",
  edit: "Edit",
  booking: "Booking",
  bookDate: "Book date",
  binder: "Binder",
  deposit: "Deposit",
  sales: "Sales",
  agent: "Agent",
  split: "Split with",
  noSplit: "No split",
  merchant: "Merchant",
  cancellation: "Cancellation",
  cancelled: "Cancelled",
  refund: "Refund",
  noRefund: "No refund",
  reason: "Reason",
  recordedBy: "Recorded by",
  unspecified: "Unspecified",
  notes: "Notes",
  openCancellation: "Open cancellation",
  sheet: "Sheet evidence",
  cancelNote: "Verify in Master Sheet checks the cancellation, refund, booking and any linked lead together.",
  lead: "Lead",
  openLead: "Open linked lead",
  referral: "Referral · No attached lead",
  recordCancellation: "Record cancellation",
  sheetQueue: "Sheet queue",
  identifiers: "Record identifiers",
  technical: "Technical IDs",
  jobNumber: "Job number",
  mongoId: "Mongo ID",
  noJob: "This booking has no job number, so there is no job timeline yet.",
  notFound: "This booking could not be read.",
  active: "Active",
  deleted: "Booking deleted",
  deletedHint: "The sheet rows are being removed. Back to Bookings when you are done.",
  booked: (date: string, source: string | null) => `Booked ${date}${source ? ` · ${source}` : ""}`,
  delete: "Delete",
} as const;

export function bookingRecordTabs(options: { canEdit: boolean }): RecordTab<BookingRecordTabKey>[] {
  const c = BOOKING_RECORD_COPY;
  return [
    { key: "overview", label: c.overview },
    { key: "timeline", label: c.timeline },
    { key: "source", label: c.source },
    ...(options.canEdit ? [{ key: "edit" as const, label: c.edit }] : []),
  ];
}

/** Overview and Source & IDs for a loaded booking. Pure over props so role tests render it. */
export function BookingRecordSections({
  record,
  tab,
  isOwner,
  readOnly = false,
  connect = false,
}: {
  record: AdminRecord;
  tab: "overview" | "source";
  isOwner: boolean;
  readOnly?: boolean;
  connect?: boolean;
}) {
  const c = BOOKING_RECORD_COPY;
  const id = getRecordId(record);
  if (tab === "source") {
    return (
      <>
        <RecordBox title="Source" icon="source" testId="booking-record-source">
          <SourceTab uiResource="bookings" record={record} />
          <LeadSheetProof record={record} model="BookedLead" canVerify={isOwner} />
        </RecordBox>
        <RecordBox title={c.identifiers} icon="ids" testId="booking-record-ids">
          <RecordLine label={c.jobNumber}>{stringValue(record.job_no) ? <span className="rp-copy">{stringValue(record.job_no)}</span> : "—"}</RecordLine>
          <details className="rp-ids">
            <summary>{c.technical}</summary>
            <RecordLine label={c.mongoId}>
              <span className="rp-copy">{id}</span>
            </RecordLine>
          </details>
        </RecordBox>
      </>
    );
  }
  const shares = agentShares(record);
  const cancelled = isCancelledBooking(record);
  const cancellation = bookingCancellation(record);
  const cancellationId = cancellationIdOf(record);
  const refund = bookingRefund(record);
  const lead = storedLead(record);
  const cancellationHref = cancellationId ? recordHref("cancelled_lead", cancellationId) : null;
  return (
    <>
      {!lead && record.is_referral_booking !== true && (
        <RecordBox title={c.lead} icon="lead" testId="booking-record-lead" wide>
          <BookingStoredLeadSection embedded startOpen={connect} record={record} readOnly={readOnly} />
        </RecordBox>
      )}
      <div className="rp-actions">
        {!readOnly && canRecordCancellation(record) ? (
          <Link className="crm-button crm-button--quiet crm-button--sm tf-cancel" href={recordCancellationHref(id)} data-testid="booking-record-cancel">
            {c.recordCancellation}
          </Link>
        ) : null}
        <Link className="crm-link" href={isOwner?"/systems?tab=sheets":"/bookings/sheet-queue"}>
          {c.sheetQueue} →
        </Link>
      </div>
      <div className="rp-column">
        <RecordBox title={c.booking} icon="booking" testId="booking-record-booking">
          <div className="rp-facts">
            <RecordLine label={c.bookDate}>{bookDateText(record)}</RecordLine>
            <RecordLine label={c.binder}>{moneyText(record.total_binder_amount)}</RecordLine>
            <RecordLine label={c.deposit}>{moneyText(record.deposit_amount)}</RecordLine>
          </div>
        </RecordBox>
        <RecordBox title={c.sales} icon="sales" testId="booking-record-sales">
          <RecordLine label={c.agent}>{shares[0] ? `${shares[0].name}${shares[0].binder !== null ? ` · ${moneyText(shares[0].binder)}` : ""}` : "—"}</RecordLine>
          <RecordLine label={c.split}>{shares[1] ? `${shares[1].name}${shares[1].binder !== null ? ` · ${moneyText(shares[1].binder)}` : ""}` : c.noSplit}</RecordLine>
          <RecordLine label={c.merchant}>{stringValue(record.merchant) ?? "—"}</RecordLine>
        </RecordBox>
        {cancelled ? (
          <RecordBox title={c.cancellation} icon="cancellation" testId="booking-record-cancellation" wide>
            <RecordLine label={c.cancelled}>{cancellation?.cancel_date ? bookDateText({ book_date: cancellation.cancel_date }) : "—"}</RecordLine>
            <RecordLine label={c.refund}>
              {refund === null ? "—" : refund === 0 ? `${moneyText(0)} · ${c.noRefund}` : moneyText(refund)} · {c.deposit} {moneyText(record.deposit_amount)}
            </RecordLine>
            <RecordLine label={c.reason}>{reasonLabel(cancellation?.reason) ?? stringValue(cancellation?.reason) ?? "—"}</RecordLine>
            <RecordLine label={c.recordedBy}>{stringValue(cancellation?.cancelled_by) ?? c.unspecified}</RecordLine>
            <RecordLine label={c.notes}>{stringValue(cancellation?.notes) ?? "—"}</RecordLine>
            {cancellationHref ? (
              <div>
                <Link className="crm-link" href={cancellationHref} data-testid="booking-record-open-cancellation">
                  {c.openCancellation} →
                </Link>
              </div>
            ) : null}
          </RecordBox>
        ) : null}
      </div>
      <div className="rp-column">
        {lead || record.is_referral_booking === true ? (
          <RecordBox title={c.lead} icon="lead" testId="booking-record-lead" wide>
            {lead ? (
              <Link className="crm-link" href={leadHref(lead.kind, lead.id)} data-testid="booking-record-open-lead">
                {c.openLead} →
              </Link>
            ) : (
              <small>{c.referral}</small>
            )}
          </RecordBox>
        ) : null}
        <RecordBox title={c.sheet} icon="sheet" testId="booking-record-sheet" wide={!cancelled}>
          <LeadSheetProof record={record} model="BookedLead" canVerify={isOwner} />
          {cancelled && isOwner ? <small>{c.cancelNote}</small> : null}
        </RecordBox>
      </div>
    </>
  );
}

function BookingTimeline({ jobNo }: { jobNo: string | null | undefined }) {
  const job = jobNo?.trim() ?? "";
  const query = useQuery({
    queryKey: queryKeys.jobNumberTimeline.page(job, {}),
    queryFn: () => fetchJobNumberTimeline({ job_no: job }),
    enabled: Boolean(job),
  });
  if (!job) return <p className="crm-subtitle">{BOOKING_RECORD_COPY.noJob}</p>;
  return (
    <div className="rp-box rp-box--wide">
      <RecordTimeline
        result={query.data}
        searched
        loading={query.isLoading}
        error={query.isError ? (query.error instanceof Error ? query.error.message : "Unable to load the job timeline.") : undefined}
      />
    </div>
  );
}

export function BookingRecordPage({ id }: { id: string }) {
  const c = BOOKING_RECORD_COPY;
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const isOwner = useDashboardRole() === "owner";
  const facets = useFacetOptions();
  const listSearch = listQuery(searchParams ?? new URLSearchParams());
  const state = useMemo(() => parseBookingsUrl(searchParams), [searchParams]);
  const pipeline = useBookingPipeline(state);

  const detail = useQuery({
    queryKey: queryKeys.details.resource("booked-leads", id),
    queryFn: () => fetchAdminDetail<AdminRecord>("booked-leads", id),
  });
  const record = detail.data ?? null;
  const isReferral = record?.is_referral_booking === true;
  const config = useMemo(() => {
    const base = withFacetOptions(operationalConfigs.bookings, facets);
    // A Referral keeps its Referral source; the server refuses any other.
    return isReferral ? { ...base, editFields: base.editFields.filter((field) => field.key !== "source") } : base;
  }, [facets, isReferral]);
  const canEdit = !config.readOnly;
  const tabs = bookingRecordTabs({ canEdit: canEdit || isOwner });
  const requested = searchParams?.get("tab");
  const tab: BookingRecordTabKey = tabs.some((entry) => entry.key === requested) ? (requested as BookingRecordTabKey) : "overview";

  const ids = pipeline.items.map((item) => getRecordId(item));
  const step = recordStep(ids, id, { total: pipeline.exactTotal, canLoadMore: pipeline.hasMore });
  // "Next" asked from the last loaded record: step forward once the next page arrives (only from that record).
  const pendingFrom = useRef<string | null>(null);
  const go = (nextId: string) => router.replace(bookingPageHref(nextId, listSearch, tab === "edit" ? null : tab));
  useEffect(() => {
    if (pendingFrom.current === id && step.nextId) {
      pendingFrom.current = null;
      go(step.nextId);
    }
    // `go` reads the current URL state; the effect only needs the arrival of the next record.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.nextId]);

  // Opened from a conflict's button: the reviewed fix sits above the tabs' content and Back returns to Conflicts.
  const conflictId = isOwner ? searchParams?.get("conflict") ?? null : null;
  const fromConflict = useOpenConflict(conflictId);
  const [fixing, setFixing] = useState<typeof fromConflict.conflict>(null);
  if (fromConflict.conflict && !fixing && fromConflict.conflict.sides.vantage?.booking_id === id) setFixing(fromConflict.conflict);

  const [deleted, setDeleted] = useState(false);
  const remove = useRecordDelete({ onDeleted: () => setDeleted(true) });
  // Opened from the Outreach Desk numbers: Back returns there.
  const siReturn = salesIntelligenceReturnHref(searchParams);
  const back = () => {
    if (siReturn) {
      router.push(siReturn);
      return;
    }
    if (conflictId) {
      router.push(CONFLICTS_PATH);
      return;
    }
    const listHref = `${BOOKINGS_PATH}${listSearch}`;
    if (typeof window !== "undefined" && window.sessionStorage.getItem("vantage:record-origin") === listHref && window.history.length > 1) {
      router.back();
    } else {
      router.push(listHref);
    }
  };
  const setTab = (next: BookingRecordTabKey) => router.replace(bookingPageHref(id, listSearch, next === "overview" ? null : next));
  const status = record ? bookingStatus(record) : null;

  return (
    <RecordPageFrame<BookingRecordTabKey>
      testId="booking-record-page"
      backLabel={siReturn ? "Back to the Outreach Desk" : conflictId ? CONFLICTS_COPY.back : c.back}
      onBack={back}
      step={step}
      onPrev={() => step.prevId && go(step.prevId)}
      onNext={() => {
        if (step.nextId) go(step.nextId);
        else if (step.nextNeedsLoad) {
          pendingFrom.current = id;
          pipeline.fetchMore();
        }
      }}
      loadingNext={pipeline.fetchingMore}
      title={record ? bookingName(record) : detail.isError ? c.notFound : <SkeletonLine width="40%" height={24} />}
      badges={record && status ? <Pill variant={status.variant}>{isCancelledBooking(record) ? `× ${c.cancelled}` : status.label}</Pill> : null}
      jobNo={record ? (stringValue(record.job_no) ?? null) : null}
      subline={record ? c.booked(bookDateText(record), bookingSourceText(record)) : null}
      tabs={tabs}
      activeTab={tab}
      onTab={setTab}
    >
      {deleted ? (
        <div className="rp-box rp-box--wide">
          <Notice icon={Ban} tone="green" title={remove.message ?? c.deleted}>
            {c.deletedHint}
          </Notice>
          {remove.sheetSync ? <SheetWriteReceipt save={remove.sheetSync} /> : null}
        </div>
      ) : null}
      {!deleted && detail.isError ? <ReadFailure what={c.notFound} error={detail.error} onRetry={() => void detail.refetch()} /> : null}
      {!deleted && record && conflictId && tab === "overview" ? (
        fixing ? <ConflictFixCard key={fixing._id} conflict={fixing} record={record} onSaved={() => void detail.refetch()} />
          : fromConflict.loading ? <SkeletonLine width="60%" height={16} /> : <ConflictUnavailable error={fromConflict.error} />
      ) : null}
      {!deleted && record && (tab === "overview" || tab === "source") ? (
        <BookingRecordSections key={id} record={record} connect={state.connect} tab={tab} isOwner={isOwner} readOnly={Boolean(config.readOnly)} />
      ) : null}
      {!deleted && record && tab === "timeline" ? <BookingTimeline jobNo={stringValue(record.job_no)} /> : null}
      {!deleted && record && tab === "edit" ? (
        <div className="rp-box rp-box--wide">
          {canEdit ? (
            <EditForm
              config={config}
              record={record}
              resource="booked-leads"
              uiResource="bookings"
              onSaved={() => {
                void detail.refetch();
                void queryClient.invalidateQueries({ queryKey: queryKeys.lists.all });
              }}
            />
          ) : null}
          {isOwner ? (
            <div>
              <button type="button" className="crm-button crm-button--danger crm-button--sm" onClick={() => remove.request({ resource: "bookings", record })} data-testid="booking-record-delete">
                {productionDeleteLabel("bookings", hasAttachedCancellation(record))}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      <DeleteConfirmationDialog target={remove.target} pending={remove.pending} error={remove.error} onCancel={remove.cancel} onConfirm={remove.confirm} />
    </RecordPageFrame>
  );
}
