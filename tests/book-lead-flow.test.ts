import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BookLeadDetailsStep, BookLeadReceiptStep, BookLeadReviewStep, BookLeadSubjectCard } from "../components/bookings/book-lead-flow";
import {
  allocationPreview,
  bookReviewRows,
  buildBookRequest,
  createAttemptKeys,
  draftAfterLeadChange,
  emptyBookDraft,
  normalizedJob,
  withSubmissionId,
  type BookDraft,
  type BookSubject,
} from "../components/bookings/book-lead-model";
import { BookingRefusedError, readBookingFileResponse } from "../lib/api/admin";

const LEAD = { _id: "64c0f47e4d8b0e6666666666", name: "Jamie Reed", phone_number: "5550100001", job_no: "5562401", quoted: 4280, pickup_city: "Austin", delivery_city: "Denver" };
const formLead: BookSubject = { kind: "lead", leadType: "FormLead", lead: LEAD };
const filled = (patch: Partial<BookDraft> = {}): BookDraft => ({
  ...emptyBookDraft("2026-12-17", LEAD),
  binder: "1850.01",
  deposit: "650",
  merchant: "Stripe",
  agent: "Maya",
  ...patch,
});
const render = (element: ReactElement) => renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, element));

test("Granot amounts never prefill: a new draft and a lead change keep official amounts blank or as typed", () => {
  const fresh = emptyBookDraft("2026-12-17", LEAD);
  assert.deepEqual([fresh.binder, fresh.deposit, fresh.merchant, fresh.agent, fresh.jobNo], ["", "", "", "", "5562401"]);
  const html = render(
    createElement(BookLeadDetailsStep, { subject: formLead, draft: fresh, onChange: () => {}, agentOptions: [], merchantOptions: [], sourceOptions: [], errors: [], onReview: () => {}, backHref: null }),
  );
  assert.ok(html.includes("Granot estimate $4,280 · reference only"));
  assert.ok(!html.includes('value="4280'), "no field holds the Granot estimate");
  assert.ok(!/use granot/i.test(html), "no Use Granot amounts action");
});

test("Change Lead keeps the draft: typed values stay, an untouched job follows the lead, a typed job asks again", () => {
  const other = { ...LEAD, _id: "64c0f47e4d8b0e7777777777", job_no: "5562499" };
  const reason = "Granot merged the customer's two quotes";
  const cases: Array<[string, BookDraft, string]> = [
    ["untouched job follows", filled(), "5562499"],
    ["typed job and its reason stay", filled({ jobNo: "5562401", jobTouched: true, jobReason: reason }), "5562401"],
  ];
  for (const [name, draft, job] of cases) {
    const next = draftAfterLeadChange(draft, other);
    assert.deepEqual([next.binder, next.deposit, next.merchant, next.agent, next.jobNo, next.jobReason], ["1850.01", "650", "Stripe", "Maya", job, draft.jobReason], name);
  }
});

test("split preview in cents: spare cent to the primary agent", () => {
  const cases: Array<[string, string, string, string]> = [
    ["1850.01", "Maya", "Eli", "Maya $925.01 · Eli $925.00"],
    ["1850", "Maya", "Eli", "Maya $925.00 · Eli $925.00"],
    ["0.01", "Maya", "Eli", "Maya $0.01 · Eli $0.00"],
    ["1850.01", "Maya", "", "Maya $1,850.01"],
    ["", "Maya", "Eli", "Enter the binder and agent to preview the split."],
  ];
  for (const [binder, agent, split, expected] of cases) assert.equal(allocationPreview(binder, agent, split), expected, binder);
});

test("requests: leadless and referral are explicit, a lead booking asks the server to refuse instead of overwrite", () => {
  const cases: Array<[string, BookSubject, Partial<BookDraft>, string | Record<string, unknown>]> = [
    ["no subject", null, {}, "Find the lead, or choose Leadless or Referral explicitly."],
    ["booked lead", { kind: "lead", leadType: "FormLead", lead: { ...LEAD, booked: "64c0f47e4d8b0e1111111111" } }, {}, "This lead can't be booked. Choose a different lead."],
    ["job differs, no reason", formLead, { jobNo: "5562499", jobTouched: true }, "Explain the different job number in 10 to 500 characters, or change the lead."],
    ["job differs, reason too short", formLead, { jobNo: "5562499", jobTouched: true, jobReason: "  typo  " }, "Explain the different job number in 10 to 500 characters, or change the lead."],
    ["job differs, reason sent", formLead, { jobNo: "5562499", jobTouched: true, jobReason: "  Granot merged two quotes  " }, { mode: "source", job_no: "5562499", job_no_override_reason: "Granot merged two quotes" }],
    ["same job, no reason sent", formLead, { jobReason: "left over from before" }, { mode: "source", job_no: "5562401", job_no_override_reason: undefined }],
    ["referral without customer", { kind: "referral" }, {}, "Enter the customer name."],
    ["leadless without source", { kind: "leadless" }, {}, "Choose the source company."],
    ["form lead", formLead, {}, { mode: "source", lead_type: "FormLead", form_lead_id: LEAD._id, job_no: "5562401", binder_amount: 1850.01, require_unbooked_lead: true }],
    ["call lead", { kind: "lead", leadType: "CallLead", lead: LEAD }, {}, { mode: "source", lead_type: "CallLead", call_job_no: "5562401", call_phone_number: "5550100001", require_unbooked_lead: true }],
    ["leadless", { kind: "leadless" }, { sourceCompany: "top10_leads" }, { mode: "leadless", source_company: "top10_leads", total_binder_amount: 1850.01, form_lead_id: undefined, lead_type: undefined }],
    ["referral", { kind: "referral" }, { customerName: "Pat Doe" }, { mode: "referral", customer_name: "Pat Doe", total_binder_amount: 1850.01, lead_type: undefined }],
  ];
  for (const [name, subject, patch, expected] of cases) {
    const built = buildBookRequest(subject, filled(patch));
    if (typeof expected === "string") {
      assert.ok(!built.ok && built.errors.includes(expected), name);
      continue;
    }
    assert.ok(built.ok, name);
    const { mode, ...fields } = expected;
    assert.equal(built.ok && built.request.mode, mode, name);
    for (const [key, value] of Object.entries(fields)) assert.deepEqual(built.ok && built.request.payload[key], value, `${name}: ${key}`);
  }
});

test("replay key: one per intent, reused for a retry of the same body, new when the body changes, never on leadless", () => {
  let n = 0;
  const attempt = createAttemptKeys(() => `key-${++n}`);
  const form = buildBookRequest(formLead, filled());
  const leadless = buildBookRequest({ kind: "leadless" }, filled({ sourceCompany: "top10_leads" }));
  assert.ok(form.ok && leadless.ok);
  const first = withSubmissionId(form.request, attempt.keyFor).submission_id;
  assert.equal(withSubmissionId(form.request, attempt.keyFor).submission_id, first, "retry reuses the key");
  const changed = buildBookRequest(formLead, filled({ deposit: "700" }));
  assert.ok(changed.ok);
  assert.notEqual(withSubmissionId(changed.request, attempt.keyFor).submission_id, first, "changed body, new key");
  assert.equal("submission_id" in withSubmissionId(leadless.request, attempt.keyFor), false);

  const replay = readBookingFileResponse(201, "Created", { ok: true, data: { booking: { _id: "64c0f47e4d8b0e4444444444" }, replayed: true } });
  assert.deepEqual(replay, { bookingId: "64c0f47e4d8b0e4444444444", reconciliationCaseId: null, replayed: true });
  // The matched lead travels with the booking; a part that can't be read is dropped and never hides the save.
  const lead = { lead_model: "CallLead", lead_id: "64c0f47e4d8b0e6666666666", name: "Jamie Reed", phone_number: null, job_no: "5562401", source: null, received_at: null, matched_by: ["phone"] };
  const matched = readBookingFileResponse(201, "Created", { ok: true, data: {
    booking: { _id: "64c0f47e4d8b0e4444444444" },
    lead_result: { linked: false, reason: "a_new_reason", lead: null, suggestions: [lead, { lead_id: 7 }], differences: [{ field: "job_number", booking: "P1" }] },
  } });
  assert.deepEqual(matched.leadResult, { linked: false, reason: null, lead: null, suggestions: [lead], differences: [] });
  assert.throws(
    () => readBookingFileResponse(500, "Server Error", { ok: false, error: 'Unknown employee auto-match rule "form_lid_exact" in EMPLOYEE_BOOKING_AUTO_MATCH_RULES' }),
    (error: unknown) => error instanceof Error && /Check Bookings/.test(error.message) && !/form_lid_exact|EMPLOYEE_BOOKING/.test(error.message),
  );
  assert.throws(
    () => readBookingFileResponse(409, "Conflict", { ok: false, error: "This lead already has a booking", reason: "lead_already_booked", existing_booking_id: "64c0f47e4d8b0e4444444444" }),
    (error: unknown) => error instanceof BookingRefusedError && error.reason === "lead_already_booked" && error.existingBookingId === "64c0f47e4d8b0e4444444444",
  );
});

test("the steps render: explicit choices without a lead, review rows, receipt with the sheet receipt", () => {
  const none = render(createElement(BookLeadSubjectCard, { subject: null, onChangeLead: () => {}, onChooseKind: () => {} }));
  for (const text of ["No lead linked yet", "Find a lead", "Leadless", "Referral"]) assert.ok(none.includes(text), text);
  const linked = render(createElement(BookLeadSubjectCard, { subject: formLead, onChangeLead: () => {}, onChooseKind: () => {} }));
  assert.ok(linked.includes("Change Lead") && linked.includes("Jamie Reed"));

  const rows = bookReviewRows(formLead as Exclude<BookSubject, null>, filled({ splitAgent: "Eli" }));
  const review = render(createElement(BookLeadReviewStep, { rows, error: null, pending: false, onEdit: () => {}, onFile: () => {} }));
  for (const text of ["5562401", "$1,850.01 / $650.00", "Maya $925.01 · Eli $925.00", "Save the official booking and queue Master Booked.", "File booking"]) {
    assert.ok(review.includes(text) || rows.some((row) => row.value.includes(text)), `review: ${text}`);
  }
  const receipt = render(createElement(BookLeadReceiptStep, { filed: { bookingId: "64c0f47e4d8b0e4444444444", reconciliationCaseId: null, replayed: false }, leadHref: "/leads?lead=x&lk=form", onAnother: () => {} }));
  assert.ok(receipt.includes("Booking filed") && receipt.includes("sheet-receipt") && receipt.includes("/bookings/64c0f47e4d8b0e4444444444"));
});

test("the job comparison mirrors the server's normalizeJobNo, so a reason is asked for exactly when it is required", () => {
  const cases: Array<[string, string, boolean]> = [
    ["5562401", " 5562401 ", true],
    ["p5562401", "P5562401", true],
    ["P-5562401", "P 5562401", true],
    ["5562 401", "5562401", false],
    ["P5562401", "5562401", false],
  ];
  for (const [left, right, same] of cases) assert.equal(normalizedJob(left) === normalizedJob(right), same, `${left} vs ${right}`);
});
