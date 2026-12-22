"use client";
/**
 * Record cancellation (Booking workflows mockup, "Booking → Cancellation"): 1 · Details → 2 · Review → 3 · Receipt.
 * Entry points: `?booked_lead=<id>` from a booking's Record cancellation action, or the booking picker when the page
 * opens without one. It sends the same body to the same endpoint as before (`createCancellation`). Nothing is
 * pre-filled except the date and, when the signed-in user matches a roster name, Recorded by. From a conflict
 * (`&conflict=<id>`) the Owner's sheet also fills the refund and its date; the reason is still chosen here. Going back from Review
 * keeps the draft. A repeat submit whose first answer was lost gets the server's "already cancelled" 409, which names
 * the existing cancellation; the Receipt then shows that cancellation instead of an error.
 */
import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, Info } from "lucide-react";
import { ConflictUnavailable } from "@/components/bookings/conflicts/conflict-fix-card";
import { FIX_COPY } from "@/components/bookings/conflicts/conflicts-copy";
import { useOpenConflict } from "@/components/bookings/conflicts/use-booking-conflicts";
import { bookDateText, bookingName, bookingSourceText, cancellationIdOf, canRecordCancellation, isCancelledBooking, moneyText } from "@/components/bookings/booking-card-model";
import { invalidateOperationalMutations, stringValue } from "@/components/operational/operational-helpers";
import { BookingFlowNote, BookingFlowProgress, BookingFlowReview, type BookingFlowStep } from "@/components/records/booking-flow";
import { SheetWriteReceipt } from "@/components/records/sheet-write-receipt";
import { CrmCard, CrmSelect, Chip, Notice, PageHeader, ReadFailure, SkeletonLine } from "@/components/ui/crm/primitives";
import { createCancellation, fetchAdminDetail, type AdminRecord } from "@/lib/api/admin";
import { useFacetOptions } from "@/lib/api/facets";
import { CANCELLATION_REASON_OPTIONS } from "@/lib/constants/domain";
import { floridaCalendarDateInputValue } from "@/lib/floridaTime";
import { queryKeys } from "@/lib/query/keys";
import { BookingPicker } from "./booking-picker";
import { bookingPanelHref } from "./cancellation-card-model";
import { RECORD_CANCELLATION_COPY as COPY, reasonLabel } from "./cancellations-copy";
import {
  buildCancellationPayload,
  cancellationOutcome,
  cancellationReviewRows,
  defaultRecordedBy,
  type CancellationOutcome,
  type CancellationPayload,
} from "./record-cancellation-model";

function cancellationHref(id: string | null): string {
  return id ? `/bookings/cancellations?record=${encodeURIComponent(id)}` : "/bookings/cancellations";
}

/** The booking the cancellation is for: customer, job #, booked date, binder and deposit for reference. */
export function CancellationBookingSummary({ record }: { record: AdminRecord }) {
  const job = stringValue(record.job_no);
  const agent = stringValue(record.agent);
  const source = bookingSourceText(record) ?? stringValue(record.merchant);
  return (
    <div className="bf-subject" data-testid="cancellation-booking-facts">
      <div className="bf-subject__head">
        <span className="bf-subject__name">{bookingName(record)}</span>
        {job ? <span className="sheet-receipt__job">{`${COPY.job} #${job}`}</span> : null}
      </div>
      <div className="bf-subject__facts">
        <span>{`${COPY.booked} ${bookDateText(record)}`}</span>
        <span>{`${moneyText(record.total_binder_amount)} ${COPY.binder}`}</span>
        <span>{`${moneyText(record.deposit_amount)} ${COPY.deposit}`}</span>
        {source ? <span>{source}</span> : null}
        {agent ? <span>{agent}</span> : null}
      </div>
      <small>{COPY.noPayment}</small>
    </div>
  );
}

export type CancellationDraftState = { cancelDate: string; refund: string; reason: string; notes: string; by: string };

export function CancellationDetailsStep({
  record,
  draft,
  onChange,
  byOptions,
  error,
  onReview,
  onChangeBooking,
}: {
  record: AdminRecord;
  draft: CancellationDraftState;
  onChange: (patch: Partial<CancellationDraftState>) => void;
  byOptions: Array<{ value: string; label: string }>;
  error: string | null;
  onReview: () => void;
  onChangeBooking: () => void;
}) {
  const deposit = moneyText(record.deposit_amount);
  return (
    <form
      className="bf"
      data-testid="cancellation-details"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onReview();
      }}
    >
      <div className="bf-fields">
        <label className="bf-field">
          <span className="bf-field__label">{COPY.cancelDate}</span>
          <input type="date" className="crm-input" value={draft.cancelDate} onChange={(event) => onChange({ cancelDate: event.target.value })} required />
        </label>
        <div className="bf-field">
          <label htmlFor="cancellation-refund">
            <span className="bf-field__label">{COPY.refund}</span>
          </label>
          <input
            id="cancellation-refund"
            type="text"
            inputMode="decimal"
            className="crm-input"
            value={draft.refund}
            onChange={(event) => onChange({ refund: event.target.value })}
            aria-describedby="cancellation-refund-hint cancellation-refund-ref"
            required
          />
          <span id="cancellation-refund-hint" className="bf-field__hint">{COPY.refundHint}</span>
          <span id="cancellation-refund-ref" className="bf-field__ref">{COPY.depositReference(deposit)}</span>
        </div>
        <div className="bf-field bf-field--wide">
          <span className="bf-field__label" id="cancellation-reason-label">{COPY.reasonLabel}</span>
          <div className="bf-reasons" role="group" aria-labelledby="cancellation-reason-label">
            {CANCELLATION_REASON_OPTIONS.map((option) => (
              <Chip key={option.value} active={draft.reason === option.value} onClick={() => onChange({ reason: option.value })}>
                {reasonLabel(option.value) ?? option.value}
              </Chip>
            ))}
          </div>
        </div>
        <div className="bf-field">
          <span className="bf-field__label">{COPY.recordedBy}</span>
          <CrmSelect label={COPY.recordedBy} value={draft.by} options={byOptions} active={Boolean(draft.by)} onChange={(next) => onChange({ by: next })} />
        </div>
        <label className="bf-field bf-field--wide">
          <span className="bf-field__label">{COPY.notes}</span>
          <textarea className="crm-input" rows={3} value={draft.notes} onChange={(event) => onChange({ notes: event.target.value })} />
        </label>
      </div>
      {error ? (
        <p className="bf-error" role="alert" data-testid="cancellation-details-error">
          {error}
        </p>
      ) : null}
      <div className="bf-actions">
        <button type="button" className="crm-button crm-button--quiet" onClick={onChangeBooking}>
          {COPY.changeBooking}
        </button>
        <div className="bf-actions__end">
          <Link href={bookingPanelHref(stringValue(record._id) ?? stringValue(record.id) ?? "")} className="crm-button crm-button--quiet">
            {COPY.keepBooking}
          </Link>
          <button type="submit" className="crm-button crm-button--primary">
            {COPY.toReview}
          </button>
        </div>
      </div>
    </form>
  );
}

export function CancellationReviewStep({
  rows,
  error,
  pending,
  onEdit,
  onSubmit,
}: {
  rows: Array<{ label: string; value: string }>;
  error: string | null;
  pending: boolean;
  onEdit: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="bf" data-testid="cancellation-review">
      <BookingFlowReview rows={rows} testId="cancellation-review-rows" />
      <BookingFlowNote testId="cancellation-review-copy">
        <p>{COPY.reviewCopy}</p>
      </BookingFlowNote>
      {error ? (
        <div className="bf">
          <ReadFailure what={COPY.failed} error={error} inset />
          <p className="bf-field__hint" style={{ margin: 0 }}>{COPY.retryHint}</p>
        </div>
      ) : null}
      <div className="bf-actions">
        <button type="button" className="crm-button crm-button--quiet" onClick={onEdit} disabled={pending}>
          {COPY.editDetails}
        </button>
        <div className="bf-actions__end">
          <button type="button" className="crm-button crm-button--danger" onClick={onSubmit} disabled={pending} data-testid="cancellation-submit">
            {pending ? COPY.submitting : COPY.submit}
          </button>
        </div>
      </div>
    </div>
  );
}

export function CancellationReceiptStep({ outcome, onAnother }: { outcome: CancellationOutcome; onAnother: () => void }) {
  return (
    <div className="bf" data-testid="cancellation-receipt" data-already={outcome.alreadyRecorded ? "true" : "false"}>
      <BookingFlowProgress step="receipt" />
      {outcome.alreadyRecorded ? (
        <Notice icon={Info} title={COPY.alreadyTitle} tone="amber" testId="cancellation-already-recorded">
          <p style={{ margin: 0 }}>{COPY.alreadyBody}</p>
        </Notice>
      ) : (
        <Notice icon={Check} title={COPY.doneTitle} tone="green" testId="cancellation-recorded" />
      )}
      {outcome.cancellationId ? <SheetWriteReceipt entityModel="CancelledLead" entityId={outcome.cancellationId} save={outcome.sheetSync} /> : null}
      <div className="crm-toolbar">
        <Link href={cancellationHref(outcome.cancellationId)} className="crm-button crm-button--quiet crm-button--sm">
          {COPY.doneCancellation}
        </Link>
        <Link href={bookingPanelHref(outcome.bookingId)} className="crm-button crm-button--quiet crm-button--sm">
          {COPY.doneBooking}
        </Link>
        <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={onAnother}>
          {COPY.another}
        </button>
      </div>
    </div>
  );
}

function CancelFlow({
  bookingId,
  prefill,
  adminEmail,
  onChangeBooking,
  onDone,
}: {
  bookingId: string;
  prefill: { cancelDate: string | null; refund: string } | null;
  adminEmail: string | null;
  onChangeBooking: () => void;
  onDone: (outcome: CancellationOutcome) => void;
}) {
  const queryClient = useQueryClient();
  const facets = useFacetOptions();
  const booking = useQuery({
    queryKey: queryKeys.details.resource("booked-leads", bookingId),
    queryFn: () => fetchAdminDetail<AdminRecord>("booked-leads", bookingId),
  });

  const [step, setStep] = useState<Exclude<BookingFlowStep, "receipt">>("details");
  const [fields, setFields] = useState(() => ({ cancelDate: prefill?.cancelDate ?? floridaCalendarDateInputValue(), refund: prefill?.refund ?? "", reason: "", notes: "" }));
  const [byOverride, setByOverride] = useState<string | null>(null);
  const [reviewed, setReviewed] = useState<CancellationPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const rosterNames = facets.agentOptions.map((option) => option.value);
  const by = byOverride ?? defaultRecordedBy(adminEmail, rosterNames);
  const byOptions = [
    { value: "", label: COPY.recordedByBlank },
    ...facets.agentOptions.map((option) => ({ value: option.value, label: option.label })),
    ...(by && !rosterNames.includes(by) ? [{ value: by, label: by }] : []),
  ];

  const mutation = useMutation({
    mutationFn: createCancellation,
    onSuccess: async (result, payload) => {
      await invalidateOperationalMutations(queryClient);
      onDone(cancellationOutcome(result, String(payload.booked_lead ?? bookingId)));
    },
    onError: (failure) => setError(failure instanceof Error ? failure.message : COPY.failed),
  });

  if (booking.isLoading) {
    return (
      <CrmCard>
        <div style={{ display: "grid", gap: 10 }} aria-busy="true">
          <SkeletonLine width="50%" height={16} />
          <SkeletonLine width="80%" />
          <SkeletonLine width="60%" />
        </div>
      </CrmCard>
    );
  }
  if (booking.isError || !booking.data) {
    return (
      <>
        <ReadFailure what={COPY.bookingFailed} error={booking.error} onRetry={() => void booking.refetch()} />
        <button type="button" className="crm-button crm-button--quiet" onClick={onChangeBooking}>
          {COPY.changeBooking}
        </button>
      </>
    );
  }

  const record = booking.data;
  const name = bookingName(record);
  const existing = isCancelledBooking(record) ? cancellationIdOf(record) : null;

  let body;
  if (isCancelledBooking(record)) {
    body = (
      <Notice icon={CircleAlert} title={COPY.alreadyCancelled} tone="amber" testId="cancellation-blocked">
        <Link href={cancellationHref(existing)} className="crm-button crm-button--quiet crm-button--sm">
          {COPY.openExisting}
        </Link>
      </Notice>
    );
  } else if (!canRecordCancellation(record)) {
    body = (
      <Notice icon={CircleAlert} title={COPY.referralBlocked} tone="amber" testId="cancellation-blocked">
        <p style={{ margin: 0 }}>{COPY.referralBlockedHint}</p>
      </Notice>
    );
  } else if (step === "review" && reviewed) {
    body = (
      <CancellationReviewStep
        rows={cancellationReviewRows(reviewed, { customer: name, deposit: moneyText(record.deposit_amount) })}
        error={error}
        pending={mutation.isPending}
        onEdit={() => {
          setError(null);
          setStep("details");
        }}
        onSubmit={() => {
          setError(null);
          mutation.mutate(reviewed);
        }}
      />
    );
  } else {
    body = (
      <CancellationDetailsStep
        record={record}
        draft={{ ...fields, by }}
        onChange={(patch) => {
          const { by: nextBy, ...rest } = patch;
          if (nextBy !== undefined) setByOverride(nextBy);
          if (Object.keys(rest).length) setFields((current) => ({ ...current, ...rest }));
        }}
        byOptions={byOptions}
        error={error}
        onChangeBooking={onChangeBooking}
        onReview={() => {
          const built = buildCancellationPayload({ bookingId, ...fields, by });
          if (!built.ok) {
            setError(built.error);
            return;
          }
          setError(null);
          setReviewed(built.payload);
          setStep("review");
        }}
      />
    );
  }

  return (
    <CrmCard title={step === "review" ? COPY.reviewTitle : COPY.title} testId="record-cancellation-sheet">
      <div className="bf crm-card__body">
        <BookingFlowProgress step={step} />
        <CancellationBookingSummary record={record} />
        {prefill && step === "details" && canRecordCancellation(record) ? <BookingFlowNote testId="cancellation-from-conflict"><p>{FIX_COPY.fromSheet}</p></BookingFlowNote> : null}
        {body}
      </div>
    </CrmCard>
  );
}

export function RecordCancellationSheet({ adminEmail = null }: { adminEmail?: string | null }) {
  const searchParams = useSearchParams();
  const fromUrl = searchParams.get("booked_lead")?.trim() || null;
  // undefined: follow the URL. A string or null: the Owner chose (or cleared) the booking on this screen.
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const [done, setDone] = useState<CancellationOutcome | null>(null);
  const bookingId = picked === undefined ? fromUrl : picked;
  const conflictId = picked === undefined && !done ? searchParams.get("conflict") : null;
  const from = useOpenConflict(conflictId);
  const fix = from.conflict?.sides.vantage?.booking_id === bookingId ? from.conflict?.suggested_fix : null;
  const prefill = fix?.action === "record_cancellation"
    ? { cancelDate: typeof fix.payload.cancel_date === "string" ? fix.payload.cancel_date : null, refund: typeof fix.payload.refund_amount === "number" ? String(fix.payload.refund_amount) : "" }
    : null;

  return (
    <div className="crm-page" style={{ padding: 0, maxWidth: 896 }}>
      <PageHeader title={COPY.title} subtitle={COPY.subtitle} />

      {conflictId && !from.loading && !prefill ? <ConflictUnavailable error={from.error} /> : null}
      {from.loading ? (
        <CrmCard><SkeletonLine width="50%" height={16} /></CrmCard>
      ) : done ? (
        <CrmCard testId="record-cancellation-receipt">
          <div className="crm-card__body" style={{ paddingTop: 16 }}>
            <CancellationReceiptStep outcome={done} onAnother={() => setDone(null)} />
          </div>
        </CrmCard>
      ) : bookingId ? (
        <CancelFlow
          key={bookingId}
          bookingId={bookingId}
          prefill={prefill}
          adminEmail={adminEmail}
          onChangeBooking={() => setPicked(null)}
          onDone={(next) => {
            setDone(next);
            setPicked(null);
          }}
        />
      ) : (
        <CrmCard title={COPY.chooseBooking} subtitle={COPY.chooseHint}>
          <div className="bf crm-card__body">
            <BookingFlowProgress step="details" />
            <BookingPicker onChoose={(id) => setPicked(id)} />
          </div>
        </CrmCard>
      )}
    </div>
  );
}
