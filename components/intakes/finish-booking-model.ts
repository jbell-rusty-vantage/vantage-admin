/**
 * Finish a booking from Granot (Booking workflows mockup: "Booking intake → Booking"): the pure rules behind the
 * Details → Review → Receipt steps of `finish-booking-sheet.tsx`, kept here so they are tested without React.
 *
 * - Nothing comes from Granot. A new booking starts blank; a review starts from the saved official booking.
 * - The match needs a written reason (10 to 500 characters) when the chosen lead is outside the job's source, or
 *   when its job number differs from the Granot job's. Both travel in `out_of_scope_override_reason`, which the
 *   server stores in the command body.
 * - Leadless ("No lead") and Referral are explicit; a lead is never made up. "No lead" needs a customer name, which
 *   is saved on the booking for provenance (Owner 2026-12-19).
 * - A Form–Call sibling pair (`detail.form_call_pair`, Owner 2026-12-19) credits the original Form by default: the
 *   server accepts that Form on the Call's case without a match reason, keeps Granot's job and records the Form's.
 * - The split is in cents, the spare cent to the primary agent (`splitBinderEvenly`).
 */
import { normalizedJob } from "@/components/bookings/book-lead-model";
import { candidateLeadName } from "@/components/granot-lifecycle/candidate-lead-facts";
import { overrideReasonProblem, type FinishMode } from "@/lib/api/bookingsToFinish";
import type { CaseFormCallPair, GranotLifecycleCandidateItem, GranotLifecycleCaseDetail } from "@/lib/api/granotLifecycle";
import { parseOfficialBookingDetails, type OfficialBookingDetails } from "@/lib/booking/officialBookingDetails";
import { parseMoneyInput } from "@/lib/booking/parseMoneyInput";
import { splitBinderEvenly } from "@/lib/booking/splitBinderEvenly";

export type FinishDraft = {
  customerName?: string;
  bookDate: string;
  binder: string;
  deposit: string;
  agentId: string;
  splitId: string;
  merchantId: string;
  /** Why the chosen lead belongs to this job (out of source, or a different job number). */
  matchReason: string;
};

type SavedBooking = NonNullable<GranotLifecycleCaseDetail["official_current"]["booking"]>;

/** A new booking starts blank (the merchant may be the last one used); a review starts from the saved booking. */
export function initialFinishDraft(booking: SavedBooking | null | undefined, rememberedMerchantId?: string): FinishDraft {
  if (booking) {
    return {
      bookDate: booking.book_date.slice(0, 10),
      binder: String(booking.total_binder_amount),
      deposit: String(booking.deposit_amount),
      agentId: booking.agent_allocations[0]?.agent_id ?? "",
      splitId: booking.agent_allocations[1]?.agent_id ?? "",
      merchantId: booking.merchant_id ?? "",
      matchReason: "",
    };
  }
  return { bookDate: "", binder: "", deposit: "", agentId: "", splitId: "", merchantId: rememberedMerchantId ?? "", matchReason: "" };
}

/** Who the booking is for. `none` means no lead is chosen yet and "No lead" was not picked. */
export type FinishSubject =
  | { kind: "lead"; lead: GranotLifecycleCandidateItem }
  /** The original Form of a Form–Call sibling pair (the Owner's default). */
  | { kind: "pair_form"; pair: CaseFormCallPair }
  | { kind: "leadless" }
  | { kind: "referral" }
  | { kind: "existing" }
  | { kind: "none" };

export function finishSubject(
  mode: FinishMode,
  lead: GranotLifecycleCandidateItem | undefined,
  noLead: boolean,
  /** A pair Form applies until the Owner picks another lead ("Use a different lead") or No lead. */
  pair?: CaseFormCallPair | null,
): FinishSubject {
  if (mode === "referral") return { kind: "referral" };
  if (mode === "review") return { kind: "existing" };
  if (noLead) return { kind: "leadless" };
  if (pair) return { kind: "pair_form", pair };
  return lead ? { kind: "lead", lead } : { kind: "none" };
}

/** The lead's job number differs from the Granot job's (compared as the server normalizes them). */
export function leadJobDiffers(lead: Pick<GranotLifecycleCandidateItem, "job_no" | "normalized_job_no">, caseJob: string): boolean {
  const leadJob = lead.normalized_job_no?.trim() || lead.job_no?.trim() || "";
  return Boolean(leadJob && caseJob.trim() && normalizedJob(leadJob) !== normalizedJob(caseJob));
}

export type MatchReasonNeed = { outOfScope: boolean; jobDiffers: boolean };

/** Whether the chosen lead needs a written match reason, and why. */
export function matchReasonNeed(subject: FinishSubject, caseJob: string): MatchReasonNeed | null {
  if (subject.kind !== "lead") return null;
  const outOfScope = subject.lead.requires_override_reason === true;
  const jobDiffers = leadJobDiffers(subject.lead, caseJob);
  return outOfScope || jobDiffers ? { outOfScope, jobDiffers } : null;
}

export const FINISH_MODEL_COPY = {
  chooseSubject: "Find the lead, or choose No lead.",
  customerNameRequired: "Enter the customer's name. With no lead attached, the name is how this booking is traced.",
  explainMatch: "Explain why this lead belongs to this job",
  pending: "Choose an agent and enter the binder to see the split.",
} as const;

/** Every problem with the draft, in field order, plus the official details when there are none. */
export function validateFinish(
  subject: FinishSubject,
  draft: FinishDraft,
  caseJob: string,
): { errors: string[]; details?: OfficialBookingDetails } {
  const errors: string[] = [];
  if (subject.kind === "none") errors.push(FINISH_MODEL_COPY.chooseSubject);
  if (subject.kind === "leadless" && !draft.customerName?.trim()) errors.push(FINISH_MODEL_COPY.customerNameRequired);
  if (matchReasonNeed(subject, caseJob)) {
    const problem = overrideReasonProblem(draft.matchReason);
    if (problem) errors.push(`${FINISH_MODEL_COPY.explainMatch}: ${problem}`);
  }
  const parsed = parseOfficialBookingDetails({
    bookDate: draft.bookDate,
    deposit: draft.deposit,
    binder: draft.binder,
    merchantId: draft.merchantId,
    primaryAgentId: draft.agentId,
    secondaryAgentId: draft.splitId,
  });
  errors.push(...parsed.errors);
  return errors.length ? { errors } : { errors, details: parsed.details };
}

const CENTS = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Money always to the cent ("$925.00"), as Review and the split show it. */
export function centsText(amount: number): string {
  return CENTS.format(amount);
}

/** "Avery Cole $925.01 · Blake Diaz $925.00": the split in cents, the spare cent to the primary agent. */
export function finishAllocation(binder: string, agentName: string | undefined, splitName: string | undefined): string {
  const amount = parseMoneyInput(binder);
  if (amount === undefined || !agentName) return FINISH_MODEL_COPY.pending;
  if (!splitName) return `${agentName} ${centsText(splitBinderEvenly(amount, 1)[0])}`;
  const [primary, secondary] = splitBinderEvenly(amount, 2);
  return `${agentName} ${centsText(primary)} · ${splitName} ${centsText(secondary)}`;
}

export type FinishNames = { agent?: string; split?: string; merchant?: string };

export function subjectLabel(subject: FinishSubject): string {
  switch (subject.kind) {
    case "lead":
      return candidateLeadName(subject.lead);
    case "pair_form":
      return `${subject.pair.form.name ?? "Original Form"} · Original Form`;
    case "leadless":
      return "No lead attached";
    case "referral":
      return "Referral · No lead attached";
    case "existing":
      return "Existing booking";
    case "none":
      return "No lead chosen";
  }
}

/** Every value Review shows before filing, in the order staff entered them. */
export function finishReviewRows(
  subject: FinishSubject,
  jobNo: string,
  draft: FinishDraft,
  names: FinishNames,
  /** A review names the saved booking's customer instead of "Existing booking". */
  existingCustomer?: string | null,
): Array<{ label: string; value: string }> {
  const binder = parseMoneyInput(draft.binder);
  const deposit = parseMoneyInput(draft.deposit);
  const lead = subject.kind === "lead" ? subject.lead : undefined;
  const name = finishCustomerName(subject, draft);
  const pair = subject.kind === "pair_form" ? subject.pair : undefined;
  return [
    {
      label: "Customer",
      value: pair
        ? `${subjectLabel(subject)}${pair.form.job_no ? ` · Form job #${pair.form.job_no}` : ""}`
        : lead
        ? `${subjectLabel(subject)}${lead.job_no ? ` · Lead job #${lead.job_no}` : ""}`
        : subject.kind === "existing" && existingCustomer
          ? existingCustomer
          : [name, subjectLabel(subject)].filter(Boolean).join(" · "),
    },
    { label: "Granot job", value: `#${jobNo}` },
    ...(pair ? [{ label: "Call", value: `Booked through the original Form${pair.call.job_no ? ` · Call job #${pair.call.job_no}` : ""}` }] : []),
    { label: "Book date", value: draft.bookDate || "—" },
    { label: "Binder", value: binder === undefined ? "—" : centsText(binder) },
    { label: "Deposit", value: deposit === undefined ? "—" : centsText(deposit) },
    { label: "Agent allocation", value: finishAllocation(draft.binder, names.agent, names.split) },
    { label: "Merchant", value: names.merchant ?? "—" },
    ...(draft.matchReason.trim() && lead ? [{ label: "Match reason", value: draft.matchReason.trim() }] : []),
  ];
}

function finishCustomerName(subject: FinishSubject, draft: FinishDraft) {
  return subject.kind === "leadless" || subject.kind === "referral" ? draft.customerName?.trim() : undefined;
}

/** The confirm-booking body for a new booking: the chosen lead (none for Leadless) and the match reason when needed. */
export function confirmBookingBody(
  detail: Pick<GranotLifecycleCaseDetail, "case_revision">,
  subject: FinishSubject,
  draft: FinishDraft,
  details: OfficialBookingDetails,
  caseJob: string,
) {
  const lead = subject.kind === "lead" ? subject.lead : undefined;
  const customerName = finishCustomerName(subject, draft);
  const selected = subject.kind === "pair_form"
    ? subject.pair.recommended_lead
    : lead ? { lead_model: lead.lead_ref.model, lead_id: lead.lead_ref.id } : undefined;
  return {
    expected_case_revision: detail.case_revision,
    ...(customerName ? { customer_name: customerName } : {}),
    ...(selected ? { selected_lead: selected } : {}),
    ...(matchReasonNeed(subject, caseJob) ? { out_of_scope_override_reason: draft.matchReason.trim() } : {}),
    official_booking_details: details,
  };
}

/**
 * The draft after Change Lead returns with a choice: every official field stays as typed. A reason written in the
 * picker (an out-of-source lead) becomes the match reason; otherwise the typed reason stays. Cancel changes nothing.
 */
export function draftAfterLeadChoice(draft: FinishDraft, pickerReason: string | undefined): FinishDraft {
  return pickerReason ? { ...draft, matchReason: pickerReason } : draft;
}

export type BookingChange = { field: string; from: string; to: string };

const centsOf = (value: number) => Math.round(value * 100);

/**
 * A Granot review: every official field the draft changes on the saved booking, old → new. An empty list means
 * nothing changed, so nothing is saved (the reviewer closes the case with No action instead).
 */
export function bookingChanges(
  booking: SavedBooking,
  draft: FinishDraft,
  names: FinishNames & { agentName?: (id: string) => string | undefined; merchantName?: (id: string) => string | undefined },
): BookingChange[] {
  const changes: BookingChange[] = [];
  const savedDate = booking.book_date.slice(0, 10);
  if (draft.bookDate && draft.bookDate !== savedDate) changes.push({ field: "Book date", from: savedDate, to: draft.bookDate });
  const binder = parseMoneyInput(draft.binder);
  if (binder !== undefined && centsOf(binder) !== centsOf(booking.total_binder_amount)) {
    changes.push({ field: "Binder", from: centsText(booking.total_binder_amount), to: centsText(binder) });
  }
  const deposit = parseMoneyInput(draft.deposit);
  if (deposit !== undefined && centsOf(deposit) !== centsOf(booking.deposit_amount)) {
    changes.push({ field: "Deposit", from: centsText(booking.deposit_amount), to: centsText(deposit) });
  }
  const savedAgents = booking.agent_allocations.map((row) => row.agent_id);
  const draftAgents = [draft.agentId, draft.splitId].filter(Boolean);
  if (draftAgents.join("|") !== savedAgents.join("|")) {
    const savedNames = booking.agent_allocations.map((row) => row.agent_name).join(" + ") || "—";
    const draftNames = draftAgents.map((id) => names.agentName?.(id) ?? id).join(" + ") || "—";
    changes.push({ field: "Agents", from: savedNames, to: draftNames });
  }
  if (draft.merchantId && draft.merchantId !== (booking.merchant_id ?? "")) {
    changes.push({ field: "Merchant", from: booking.merchant || "—", to: names.merchantName?.(draft.merchantId) ?? names.merchant ?? draft.merchantId });
  }
  return changes;
}

export const NO_CHANGE_PROBLEM = "Choose a change or close with no action.";

/** Review of an update: valid fields and at least one change, or the reason it cannot go on. */
export function validateUpdate(booking: SavedBooking | undefined, draft: FinishDraft, changes: readonly BookingChange[]): string[] {
  const checked = validateFinish({ kind: "existing" }, draft, "");
  if (!booking) return [...checked.errors, "The live official booking is unavailable, so it cannot be updated."];
  if (checked.errors.length) return checked.errors;
  return changes.length ? [] : [NO_CHANGE_PROBLEM];
}
