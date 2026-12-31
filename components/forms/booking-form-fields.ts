/**
 * Pure rules of the Precise Booking Form: the draft, the request it becomes and what the saved result says.
 * A lead never blocks a sale: the server links one it is sure of (`lead_type: "Auto"`), or saves without and says why.
 */
import type { BookRequest } from "@/components/bookings/book-lead-model";
import { leadSummaryFacts, suggestedLeadName } from "@/components/bookings/lead-suggestion-model";
import type { BookingFiled } from "@/lib/api/admin";
import type { BookingLeadSummary } from "@/lib/api/bookingLeads";
import { toLeadSourceLabelOptions, type LeadSourceCompany } from "@/lib/api/sourceCompanies";
import type { SelectOption } from "@/lib/api/types";
import { parseMoneyInput } from "@/lib/booking/parseMoneyInput";
import { isReferralSourceCompany, REFERRAL_SOURCE_COMPANY } from "@/lib/constants/domain";
import { BOOKING_FORM_COPY as COPY, NO_LEAD_REASON_COPY } from "./booking-form-copy";

export type PreciseBookingDraft = {
  customerName: string;
  jobNo: string;
  agent: string;
  binder: string;
  deposit: string;
  merchant: string;
  bookDate: string;
  splitAgent: string;
  /** One of our source labels, `referral`, or blank for "Not sure". */
  source: string;
  customerPhone: string;
  /** A LID or a Mongo ID, as typed. */
  leadId: string;
};

export function emptyPreciseBookingDraft(bookDate: string, params?: { get(name: string): string | null }): PreciseBookingDraft {
  return {
    customerName: "",
    jobNo: params?.get("call_job_no") ?? "",
    agent: "",
    binder: "",
    deposit: "",
    merchant: "",
    bookDate,
    splitAgent: "",
    source: "",
    customerPhone: params?.get("call_phone_number") ?? "",
    leadId: params?.get("lead_id") ?? "",
  };
}

/** Our active source labels in alphabetical order, so typing finds one, then Referral (which is filed without a lead). */
export function bookingSourceOptions(companies: LeadSourceCompany[] | undefined): SelectOption[] {
  const active = (companies ?? [])
    .filter((company) => company.active && !isReferralSourceCompany(company.company_slug))
    .map((company) => ({ ...company, granularities: company.granularities.filter((row) => row.active && row.crm_label.trim()) }));
  const byLabel = new Map(toLeadSourceLabelOptions(active).map((option) => [option.value.toLowerCase(), option]));
  return [
    ...[...byLabel.values()].sort((a, b) => a.label.localeCompare(b.label, "en", { sensitivity: "base" })),
    { value: REFERRAL_SOURCE_COMPANY, label: COPY.referral },
  ];
}

export function binderExceedsDeposit(draft: PreciseBookingDraft): boolean {
  const binder = parseMoneyInput(draft.binder);
  const deposit = parseMoneyInput(draft.deposit);
  return binder !== undefined && deposit !== undefined && binder > deposit;
}

/** The request for a draft, or every problem in the order the form shows its fields. */
export function buildPreciseBooking(draft: PreciseBookingDraft): { ok: true; request: BookRequest } | { ok: false; errors: string[] } {
  const value = Object.fromEntries(Object.entries(draft).map(([key, text]) => [key, text.trim()])) as PreciseBookingDraft;
  const binder = parseMoneyInput(value.binder);
  const deposit = parseMoneyInput(value.deposit);
  const errors: string[] = [
    !value.customerName && COPY.errCustomerName,
    !value.jobNo && COPY.errJobNo,
    !value.agent && COPY.errAgent,
    value.splitAgent && value.splitAgent === value.agent && COPY.errSplitAgent,
    binder === undefined && COPY.errBinder,
    deposit === undefined && COPY.errDeposit,
    !value.merchant && COPY.errMerchant,
    !/^\d{4}-\d{2}-\d{2}$/.test(value.bookDate) && COPY.errBookDate,
  ].filter((error) => typeof error === "string" && error !== "");
  if (errors.length || binder === undefined || deposit === undefined) return { ok: false, errors };

  const sale = {
    book_date: value.bookDate,
    job_no: value.jobNo,
    customer_name: value.customerName,
    ...(value.customerPhone ? { customer_phone: value.customerPhone } : {}),
    agent: value.agent,
    ...(value.splitAgent ? { split_agent: value.splitAgent } : {}),
    deposit_amount: deposit,
    merchant: value.merchant,
  };
  if (isReferralSourceCompany(value.source)) {
    return { ok: true, request: { mode: "referral", payload: { ...sale, total_binder_amount: binder } } };
  }
  return {
    ok: true,
    request: {
      mode: "source",
      payload: {
        lead_type: "Auto",
        ...sale,
        binder_amount: binder,
        ...(value.source ? { source_granularity_label: value.source } : {}),
        ...(value.leadId ? { lead_id: value.leadId } : {}),
      },
    },
  };
}

export type BookingResultView = {
  title: string;
  /** The linked lead's phone, source, date and job. */
  facts: string | null;
  differences: string[];
  /** The server's warnings, such as a source it could not save. */
  warnings: string[];
  note: string | null;
  suggestions: BookingLeadSummary[];
};

/** What the page says once the sale is saved. `linkedNow` is a suggestion the Owner linked from this result. */
export function bookingResultView(
  filed: BookingFiled,
  options: { referral: boolean; canLink: boolean; linkedNow?: BookingLeadSummary | null },
): BookingResultView {
  const result = filed.leadResult;
  const warnings = filed.warnings ?? [];
  const replayed = filed.replayed ? COPY.replayed : null;
  const lead = options.linkedNow ?? (result?.linked ? result.lead : null);
  if (lead) {
    return {
      title: COPY.linked(suggestedLeadName(lead)),
      facts: leadSummaryFacts(lead) || null,
      differences: options.linkedNow
        ? []
        : (result?.differences ?? []).map((row) => (row.field === "job_number" ? COPY.jobDiffers : COPY.sourceDiffers)(row.booking, row.lead)),
      warnings,
      note: replayed,
      suggestions: [],
    };
  }
  const plain = { facts: null, differences: [], warnings, suggestions: [] };
  if (options.referral) return { ...plain, title: COPY.savedReferral, note: replayed };
  const later = options.canLink ? COPY.linkLater : COPY.linkLaterByOwner;
  const unlinked = result && !result.linked;
  return {
    ...plain,
    title: unlinked && result.reason ? COPY.notLinked(NO_LEAD_REASON_COPY[result.reason]) : COPY.saved,
    note: [replayed, unlinked ? later : null].filter(Boolean).join(" ") || null,
    suggestions: unlinked ? result.suggestions : [],
  };
}
