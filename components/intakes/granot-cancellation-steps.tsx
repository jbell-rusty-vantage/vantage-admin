"use client";
/**
 * Record cancellation from a Granot review, when the case offers it (`capabilities.confirm_cancellation`): its own
 * Details → Review inside the finish sheet, with the chunk 2 rules (date, refund where 0 is a choice and blank is an
 * error, the seven reasons, Recorded by, notes). Files `booking-cases/<id>/confirm-cancellation` with the case and
 * booking revisions and one Idempotency-Key per body. Recording a refund does not issue a payment.
 */
import { useState } from "react";
import { BookingFlowNote, BookingFlowProgress, BookingFlowReview } from "@/components/records/booking-flow";
import { buildCancellationPayload, cancellationReviewRows, type CancellationDraft } from "@/components/cancellations/record-cancellation-model";
import { CANCELLATION_REASON_LABELS, RECORD_CANCELLATION_COPY as CANCEL } from "@/components/cancellations/cancellations-copy";
import { CrmSelect, ReadFailure } from "@/components/ui/crm/primitives";
import { confirmGranotBookingCancellation, GranotLifecycleApiError, type GranotLifecycleCaseDetail } from "@/lib/api/granotLifecycle";
import { moneyText } from "@/lib/api/bookingsToFinish";
import { saveSheetSyncOf } from "@/lib/api/saveSheetSync";
import { floridaCalendarDateInputValue } from "@/lib/floridaTime";
import { intakeOwnerCommandConflictCopy } from "./intake-copy";
import { useAttempt } from "./no-action-panel";
import type { FinishFiled } from "./finish-booking-sheet";

type SavedBooking = NonNullable<GranotLifecycleCaseDetail["official_current"]["booking"]>;

export const GRANOT_CANCEL_COPY = {
  heading: (job: string) => `Record cancellation · Booking #${job}`,
  hint: "Recording a refund here does not transfer money.",
  back: "← Back to the booking",
  toReview: "Review cancellation →",
  editDetails: "← Edit details",
  reviewCopy: "Record the cancellation and queue both tabs in Master Booked. The booking and any linked lead will show as cancelled.",
  file: "Record cancellation",
  filing: "Recording…",
  filed: "Cancellation recorded.",
  failed: "The cancellation was not recorded.",
  recordedByBlank: "Unspecified",
} as const;

export function GranotCancellationSteps({
  detail,
  booking,
  commandsEnabled,
  agentNames,
  onBack,
  onFiled,
  invalidate,
}: {
  detail: GranotLifecycleCaseDetail;
  booking: SavedBooking;
  commandsEnabled: boolean;
  agentNames: string[];
  onBack: () => void;
  onFiled: (filed: FinishFiled) => void;
  invalidate: () => Promise<void>;
}) {
  const copy = GRANOT_CANCEL_COPY;
  const attempt = useAttempt();
  const [step, setStep] = useState<"details" | "review">("details");
  const [draft, setDraft] = useState<CancellationDraft>(() => ({
    bookingId: booking.id,
    cancelDate: floridaCalendarDateInputValue(new Date()),
    refund: "",
    reason: "",
    by: "",
    notes: "",
  }));
  const [problem, setProblem] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const built = buildCancellationPayload(draft);
  const change = (patch: Partial<CancellationDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const reasons = Object.entries(CANCELLATION_REASON_LABELS).map(([value, label]) => ({ value, label }));

  const file = async () => {
    if (!built.ok) return;
    const body = {
      expected_case_revision: detail.case_revision,
      expected_booking_revision: booking.domain_revision,
      official_cancellation_details: {
        cancel_date: built.payload.cancel_date ?? draft.cancelDate,
        refund_amount: built.payload.refund_amount,
        reason: built.payload.reason,
        ...(built.payload.notes ? { notes: built.payload.notes } : {}),
        ...(built.payload.cancelled_by ? { cancelled_by: built.payload.cancelled_by } : {}),
      },
    };
    setSubmitting(true);
    setFileError(null);
    try {
      const result = await confirmGranotBookingCancellation(detail.case_id, body, attempt.keyFor(JSON.stringify(body)));
      attempt.clear();
      onFiled({
        message: result.outcome === "cancellation_created" ? copy.filed : CANCEL.alreadyTitle,
        bookingId: booking.id,
        cancellationId: result.cancellation_ref?.id,
        sheetSync: saveSheetSyncOf(result),
      });
      await invalidate();
    } catch (error) {
      if (error instanceof GranotLifecycleApiError && error.status === 409) {
        setFileError(intakeOwnerCommandConflictCopy(error.code));
        await invalidate();
      } else {
        setFileError(error instanceof Error ? error.message : copy.failed);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (step === "review" && built.ok) {
    return (
      <div className="bf" data-testid="granot-cancel-review">
        <BookingFlowProgress step="review" />
        <BookingFlowReview
          rows={cancellationReviewRows(built.payload, { customer: `${booking.customer_name ?? "—"} · Job #${detail.job_no}`, deposit: moneyText(booking.deposit_amount) })}
          testId="granot-cancel-review-rows"
        />
        <BookingFlowNote tone="amber">
          <p>{copy.reviewCopy}</p>
        </BookingFlowNote>
        {fileError ? <ReadFailure what={copy.failed} error={fileError} inset /> : null}
        <div className="bf-actions">
          <button type="button" className="crm-button crm-button--quiet" onClick={() => setStep("details")} disabled={submitting}>
            {copy.editDetails}
          </button>
          <div className="bf-actions__end">
            <button type="button" className="crm-button crm-button--danger" disabled={submitting || !commandsEnabled} onClick={() => void file()}>
              {submitting ? copy.filing : copy.file}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      className="bf"
      data-testid="granot-cancel-details"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!built.ok) {
          setProblem(built.error);
          return;
        }
        setProblem(null);
        setStep("review");
      }}
    >
      <BookingFlowProgress step="details" />
      <div className="bf-subject">
        <span className="bf-subject__name">{copy.heading(detail.job_no)}</span>
        <small>
          {booking.customer_name ?? "—"} · {moneyText(booking.total_binder_amount)} binder · {moneyText(booking.deposit_amount)} deposit
        </small>
        <small>{copy.hint}</small>
      </div>
      <div className="bf-fields">
        <label className="bf-field">
          <span className="bf-field__label">{CANCEL.cancelDate}</span>
          <input type="date" className="crm-input" value={draft.cancelDate} onChange={(event) => change({ cancelDate: event.target.value })} />
        </label>
        <label className="bf-field">
          <span className="bf-field__label">{CANCEL.refund}</span>
          <input className="crm-input" inputMode="decimal" value={draft.refund} onChange={(event) => change({ refund: event.target.value })} />
          <span className="bf-field__hint">{CANCEL.refundHint}</span>
        </label>
        <div className="bf-field">
          <span className="bf-field__label">{CANCEL.reasonLabel}</span>
          <CrmSelect label={CANCEL.reasonLabel} value={draft.reason} options={[{ value: "", label: "Choose a reason" }, ...reasons]} active={Boolean(draft.reason)} onChange={(reason) => change({ reason })} />
        </div>
        <div className="bf-field">
          <span className="bf-field__label">{CANCEL.recordedBy}</span>
          <CrmSelect
            label={CANCEL.recordedBy}
            value={draft.by}
            options={[{ value: "", label: copy.recordedByBlank }, ...agentNames.map((name) => ({ value: name, label: name }))]}
            active={Boolean(draft.by)}
            onChange={(by) => change({ by })}
          />
        </div>
        <label className="bf-field bf-field--wide">
          <span className="bf-field__label">{CANCEL.notes}</span>
          <textarea className="crm-input" rows={2} value={draft.notes} onChange={(event) => change({ notes: event.target.value })} />
        </label>
      </div>
      {problem ? (
        <ul className="bf-error" role="alert">
          <li>{problem}</li>
        </ul>
      ) : null}
      <div className="bf-actions">
        <button type="button" className="crm-button crm-button--quiet" onClick={onBack}>
          {copy.back}
        </button>
        <div className="bf-actions__end">
          <button type="submit" className="crm-button crm-button--primary">
            {copy.toReview}
          </button>
        </div>
      </div>
    </form>
  );
}
