/**
 * Pure rules of the Record cancellation flow (Details → Review → Receipt): the payload, the review rows, the outcome of
 * a save (including the server's "already cancelled" 409) and the Recorded by default.
 */
import type { SaveSheetSync } from "@/lib/api/saveSheetSync";
import { moneyText } from "@/components/bookings/booking-card-model";
import type { CreateCancellationResult } from "@/lib/api/admin";
import { parseMoneyInput } from "@/lib/booking/parseMoneyInput";
import { RECORD_CANCELLATION_COPY, reasonLabel } from "./cancellations-copy";

export type CancellationDraft = {
  bookingId: string;
  cancelDate: string;
  refund: string;
  reason: string;
  by: string;
  notes: string;
};

/** The body `createCancellation` sends: the same fields the retired form sent for a booking-selected cancellation. */
export type CancellationPayload = {
  booked_lead: string;
  cancel_date?: string;
  refund_amount: number;
  reason: string;
  cancelled_by?: string;
  notes?: string;
};

/** Blank is not zero: a blank refund is an error, "0" records no refund. */
export function buildCancellationPayload(draft: CancellationDraft): { ok: true; payload: CancellationPayload } | { ok: false; error: string } {
  const cancelDate = draft.cancelDate.trim();
  if (!cancelDate) return { ok: false, error: RECORD_CANCELLATION_COPY.dateMissing };
  const refund = parseMoneyInput(draft.refund);
  if (refund === undefined) return { ok: false, error: RECORD_CANCELLATION_COPY.refundInvalid };
  const reason = draft.reason.trim();
  if (!reason) return { ok: false, error: RECORD_CANCELLATION_COPY.reasonRequired };
  return {
    ok: true,
    payload: {
      booked_lead: draft.bookingId,
      cancel_date: cancelDate,
      refund_amount: refund,
      reason,
      cancelled_by: draft.by.trim() || undefined,
      notes: draft.notes.trim() || undefined,
    },
  };
}

/** "$250.00", or "$0.00 · no refund" so zero reads as a choice. */
export function refundReviewText(refundAmount: number): string {
  return refundAmount === 0 ? `${moneyText(0)} · ${RECORD_CANCELLATION_COPY.noRefund}` : moneyText(refundAmount);
}

/** "Sat, Oct 10, 2026" for a YYYY-MM-DD input value, read as a calendar date (no time zone shift). */
export function cancelDateText(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return value.trim() || "—";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** Every value of a valid draft, in the order the Review step shows them. */
export function cancellationReviewRows(
  payload: CancellationPayload,
  booking: { customer: string; deposit: string },
): Array<{ label: string; value: string }> {
  const copy = RECORD_CANCELLATION_COPY;
  return [
    { label: copy.rowCustomer, value: booking.customer },
    { label: copy.rowDate, value: cancelDateText(payload.cancel_date ?? "") },
    { label: copy.rowRefund, value: `${refundReviewText(payload.refund_amount)} · ${copy.depositReference(booking.deposit)}` },
    { label: copy.rowReason, value: reasonLabel(payload.reason) ?? payload.reason },
    { label: copy.rowBy, value: payload.cancelled_by ?? copy.byUnspecified },
    { label: copy.rowNotes, value: payload.notes ?? "—" },
  ];
}

/** What the Receipt step shows: a new cancellation, or the booking's existing one after a repeat submit. */
export type CancellationOutcome = {
  cancellationId: string | null;
  bookingId: string;
  alreadyRecorded: boolean;
  /** The sheet jobs the save queued, when the server named them. */
  sheetSync?: SaveSheetSync;
};

export function cancellationOutcome(result: CreateCancellationResult, bookingId: string): CancellationOutcome {
  if (result.kind === "already_recorded") return { cancellationId: result.cancellationId, bookingId, alreadyRecorded: true };
  const id = result.record._id ?? result.record.id;
  const booked = result.record.booked_lead;
  const bookedId = typeof booked === "string" ? booked : booked && typeof booked === "object" ? (booked as { _id?: unknown })._id : undefined;
  return {
    ...(result.sheetSync ? { sheetSync: result.sheetSync } : {}),
    cancellationId: typeof id === "string" && id.trim() ? id.trim() : null,
    bookingId: typeof bookedId === "string" && bookedId.trim() ? bookedId.trim() : bookingId,
    alreadyRecorded: false,
  };
}

/**
 * Recorded by defaults to the signed-in user when their name matches a roster entry: the first word of the email's
 * local part ("rusty.smith@…" → "rusty") against the roster names, case-insensitively. No match leaves it blank.
 */
export function defaultRecordedBy(email: string | null | undefined, roster: readonly string[]): string {
  const local = email?.split("@")[0]?.trim().toLowerCase();
  if (!local) return "";
  const words = local.split(/[._\-+\s]+/).filter(Boolean);
  const full = words.join(" ");
  return (
    roster.find((name) => name.trim().toLowerCase() === full) ??
    roster.find((name) => name.trim().toLowerCase() === words[0]) ??
    ""
  );
}
