/**
 * Pure rules of Book lead (Lead → Booking): the draft, its validation into one of three explicit requests (from a
 * lead, leadless, referral), the agent split preview in cents and the review rows.
 *
 * Owner rules (sprint ledger): official binder and deposit are typed by staff. Granot amounts are reference only and
 * never prefill a field. Leadless and Referral are explicit choices; no lead is ever made up. A job number different
 * from the linked lead's needs a 10–500 character reason, which the server stores with the booking. The split gives the spare cent to the primary agent.
 */
import { moneyText } from "@/components/bookings/booking-card-model";
import { estimateText, isBooked, isCancelled, isDuplicate, leadName, routeText } from "@/components/leads/lead-card-model";
import type { AdminRecord, BookingFileMode } from "@/lib/api/admin";
import { parseMoneyInput } from "@/lib/booking/parseMoneyInput";
import { splitBinderEvenly } from "@/lib/booking/splitBinderEvenly";
import { BOOK_LEAD_COPY as COPY } from "./book-lead-copy";

export type LeadType = "FormLead" | "CallLead";

/** What the booking is for. `null`: nothing chosen yet, which cannot be filed. */
export type BookSubject =
  | { kind: "lead"; leadType: LeadType; lead: AdminRecord }
  | { kind: "leadless" }
  | { kind: "referral" }
  | null;

export type BookDraft = {
  bookDate: string;
  jobNo: string;
  /** Whether the job number was typed (so Change Lead does not overwrite it). */
  jobTouched: boolean;
  /** Why the job number differs from the lead's; sent and stored only when it does. */
  jobReason: string;
  binder: string;
  deposit: string;
  merchant: string;
  agent: string;
  splitAgent: string;
  customerName: string;
  customerPhone: string;
  sourceCompany: string;
  local: string;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
}

export function leadJobNo(lead: AdminRecord | null | undefined): string {
  return lead ? text(lead.job_no) : "";
}

/**
 * Mirrors the server's `normalizeJobNo` (services/bookings/bookingIdentity.ts) exactly, so Admin asks for a job
 * reason precisely when the server will require one: NFKC, runs of non-letters/digits become one space, trimmed,
 * uppercased.
 */
/**
 * Whether two job numbers are the same job, as the server keys them: a prefixed and a bare number
 * ("P5561881" and "5561881") share their digits. Anything else compares as `normalizedJob`.
 */
export function sameJob(a: string, b: string): boolean {
  const left = normalizedJob(a);
  const right = normalizedJob(b);
  const digits = (value: string) => /^[\p{L}]*(\d+)$/u.exec(value)?.[1];
  const leftDigits = digits(left);
  const rightDigits = digits(right);
  return leftDigits && rightDigits ? leftDigits === rightDigits : left === right;
}

export function normalizedJob(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleUpperCase("en-US");
}

/** A fresh draft: today's date and the lead's job number. Amounts, merchant and agents always start blank. */
export function emptyBookDraft(bookDate: string, lead?: AdminRecord | null): BookDraft {
  return {
    bookDate,
    jobNo: leadJobNo(lead),
    jobTouched: false,
    jobReason: "",
    binder: "",
    deposit: "",
    merchant: "",
    agent: "",
    splitAgent: "",
    customerName: "",
    customerPhone: "",
    sourceCompany: "",
    local: "",
  };
}

/**
 * The draft after Change Lead: every typed value is kept, the job reason included. An untouched job number follows
 * the new lead; a typed one stays, and the reason is asked for again only if it now differs.
 */
export function draftAfterLeadChange(draft: BookDraft, lead: AdminRecord): BookDraft {
  return { ...draft, jobNo: draft.jobTouched ? draft.jobNo : leadJobNo(lead) };
}

export const JOB_REASON_MIN = 10;
export const JOB_REASON_MAX = 500;

/** A call lead is matched on the server by its job number, so a call lead that has one keeps it. */
export function jobLocked(subject: BookSubject): boolean {
  return subject?.kind === "lead" && subject.leadType === "CallLead" && leadJobNo(subject.lead) !== "";
}

/** The typed job number differs from the linked lead's (both present). */
export function jobDiffersFromLead(subject: BookSubject, draft: BookDraft): boolean {
  if (subject?.kind !== "lead") return false;
  const leadJob = leadJobNo(subject.lead);
  const typed = draft.jobNo.trim();
  return Boolean(leadJob && typed && !sameJob(leadJob, typed));
}

/** Why a lead cannot be booked, or null. */
export function leadUnavailable(lead: AdminRecord): string | null {
  if (isCancelled(lead)) return "cancelled";
  if (isBooked(lead)) return "already booked";
  if (isDuplicate(lead)) return "a duplicate";
  return null;
}

/** The Granot estimate beside the binder, for comparison only. Never a value for a field. */
export function granotReference(subject: BookSubject): string {
  if (subject?.kind !== "lead") return "";
  const estimate = estimateText(subject.lead);
  return estimate ? COPY.granotReference(estimate) : COPY.granotNone;
}

/** "Maya $925.50 · Eli $925.49": the even split in cents, the spare cent to the primary agent. */
export function allocationPreview(binder: string, agent: string, splitAgent: string): string {
  const amount = parseMoneyInput(binder);
  if (amount === undefined || !agent.trim()) return COPY.allocationPending;
  if (!splitAgent.trim() || splitAgent === agent) return `${agent} ${moneyText(amount)}`;
  const [primary, secondary] = splitBinderEvenly(amount, 2);
  return `${agent} ${moneyText(primary)} · ${splitAgent} ${moneyText(secondary)}`;
}

export type BookRequest = { mode: BookingFileMode; payload: Record<string, unknown> };

/**
 * One replay key per user intent: the same body keeps its key across retries, a changed body gets a new one (the
 * finish sheet's `useAttempt` rule, kept pure here so it is testable).
 */
export function createAttemptKeys(newKey: () => string = () => crypto.randomUUID()) {
  let current: { canonical: string; key: string } | undefined;
  return {
    keyFor(canonical: string): string {
      if (current?.canonical !== canonical) current = { canonical, key: newKey() };
      return current.key;
    },
    clear() {
      current = undefined;
    },
  };
}

/** Validates the draft into the request for its subject. Every error is listed, in field order. */
export function buildBookRequest(subject: BookSubject, draft: BookDraft): { ok: true; request: BookRequest } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!subject) errors.push(COPY.errLead);
  else if (subject.kind === "lead" && leadUnavailable(subject.lead)) errors.push(COPY.errLeadUnavailable);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.bookDate.trim())) errors.push(COPY.errDate);
  const jobNo = draft.jobNo.trim();
  if (!jobNo) errors.push(COPY.errJob);
  const differs = jobDiffersFromLead(subject, draft);
  const jobReason = draft.jobReason.trim();
  if (differs && (jobReason.length < JOB_REASON_MIN || jobReason.length > JOB_REASON_MAX)) errors.push(COPY.errJobReason);
  const binder = parseMoneyInput(draft.binder);
  if (binder === undefined) errors.push(COPY.errBinder);
  const deposit = parseMoneyInput(draft.deposit);
  if (deposit === undefined) errors.push(COPY.errDeposit);
  if (!draft.merchant.trim()) errors.push(COPY.errMerchant);
  if (!draft.agent.trim()) errors.push(COPY.errAgent);
  if (draft.splitAgent.trim() && draft.splitAgent === draft.agent) errors.push(COPY.errSplit);
  if (subject?.kind === "referral" && !draft.customerName.trim()) errors.push(COPY.errCustomer);
  if (subject?.kind === "leadless" && !draft.sourceCompany.trim()) errors.push(COPY.errSource);
  if (errors.length || !subject || binder === undefined || deposit === undefined) return { ok: false, errors };

  const shared = {
    book_date: draft.bookDate.trim(),
    agent: draft.agent.trim(),
    split_agent: draft.splitAgent.trim() || undefined,
    deposit_amount: deposit,
    merchant: draft.merchant.trim(),
  };
  if (subject.kind === "lead") {
    const id = text(subject.lead._id ?? subject.lead.id);
    const base = { ...shared, lead_type: subject.leadType, binder_amount: binder, require_unbooked_lead: true };
    return {
      ok: true,
      request: {
        mode: "source",
        payload:
          subject.leadType === "FormLead"
            ? { ...base, form_lead_id: id, job_no: jobNo, ...(differs ? { job_no_override_reason: jobReason } : {}) }
            : { ...base, call_job_no: jobNo, call_phone_number: text(subject.lead.phone_number) || undefined },
      },
    };
  }
  const contact = {
    customer_name: draft.customerName.trim() || undefined,
    customer_phone: draft.customerPhone.trim() || undefined,
    total_binder_amount: binder,
    local: draft.local.trim() || undefined,
  };
  if (subject.kind === "leadless") {
    return { ok: true, request: { mode: "leadless", payload: { ...shared, ...contact, job_no: jobNo, source_company: draft.sourceCompany.trim() } } };
  }
  return { ok: true, request: { mode: "referral", payload: { ...shared, ...contact, job_no: jobNo } } };
}

/**
 * The body that is sent. A from-lead booking carries the `submission_id` of this intent, which the server keys
 * replays on, so a retry of the same body after a lost response returns the same booking. Leadless and referral
 * bodies have no replay key (the server schema refuses one); a second one is stopped by the unique job number.
 */
export function withSubmissionId(request: BookRequest, keyFor: (canonical: string) => string): Record<string, unknown> {
  if (request.mode !== "source") return request.payload;
  return { ...request.payload, submission_id: keyFor(JSON.stringify(request.payload)) };
}

function subjectLine(subject: Exclude<BookSubject, null>): string {
  if (subject.kind === "leadless") return COPY.leadlessTitle;
  if (subject.kind === "referral") return COPY.referralTitle;
  const parts = [leadName(subject.lead), text(subject.lead.phone_number), routeText(subject.lead)].filter(Boolean);
  return `${subject.leadType === "FormLead" ? COPY.formLead : COPY.callLead} · ${parts.join(" · ")}`;
}

/** Every value of a valid request, in the order the Review step shows them. */
export function bookReviewRows(
  subject: Exclude<BookSubject, null>,
  draft: BookDraft,
  sourceLabel?: string,
): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [{ label: COPY.rowLead, value: subjectLine(subject) }];
  if (subject.kind !== "lead") rows.push({ label: COPY.rowCustomer, value: draft.customerName.trim() || "—" });
  rows.push({ label: COPY.rowJob, value: draft.jobNo.trim() });
  if (jobDiffersFromLead(subject, draft)) {
    const leadJob = leadJobNo(subject.kind === "lead" ? subject.lead : null);
    rows.push({ label: COPY.rowJobNote, value: `${draft.jobReason.trim()} (lead's job ${leadJob})` });
  }
  rows.push(
    { label: COPY.rowDate, value: draft.bookDate.trim() },
    { label: COPY.rowAmounts, value: `${moneyText(parseMoneyInput(draft.binder))} / ${moneyText(parseMoneyInput(draft.deposit))}` },
    { label: COPY.rowAllocation, value: allocationPreview(draft.binder, draft.agent, draft.splitAgent) },
    { label: COPY.rowMerchant, value: draft.merchant.trim() },
  );
  if (subject.kind === "leadless") rows.push({ label: COPY.rowSource, value: sourceLabel || draft.sourceCompany.trim() });
  if (subject.kind !== "lead" && draft.local.trim()) rows.push({ label: COPY.rowLocal, value: draft.local.trim() });
  return rows;
}
