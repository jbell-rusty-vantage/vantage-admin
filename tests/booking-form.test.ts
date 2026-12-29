import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BookingFormFailure } from "../components/forms/booking-form";
import {
  binderExceedsDeposit,
  bookingResultView,
  bookingSourceOptions,
  buildPreciseBooking,
  emptyPreciseBookingDraft,
  type PreciseBookingDraft,
} from "../components/forms/booking-form-fields";
import { BookingResult } from "../components/forms/booking-form-result";
import { DashboardRoleProvider } from "../components/layout/dashboard-role-context";
import { getBookingQuery } from "../components/operational/operational-actions";
import { BookingRefusedError, readBookingFileResponse, type BookingFiled } from "../lib/api/admin";
import { NO_LEAD_REASONS, type BookingLeadResult, type BookingLeadSummary } from "../lib/api/bookingLeads";
import type { LeadSourceCompany } from "../lib/api/sourceCompanies";

const BOOKING_ID = "64c0f47e4d8b0e4444444444";
/** A sale as it stands on the Owner's sheet. */
const sheet = (patch: Partial<PreciseBookingDraft> = {}): PreciseBookingDraft => ({
  ...emptyPreciseBookingDraft("2026-12-29"),
  customerName: "Maggie Example",
  jobNo: " P5569699 ",
  agent: "Maya",
  binder: "$1,020.00",
  deposit: "$1,020.00",
  merchant: "Elavon CC",
  ...patch,
});
const lead = (patch: Partial<BookingLeadSummary> = {}): BookingLeadSummary => ({
  lead_model: "CallLead", lead_id: "64c0f47e4d8b0e6666666666", name: "Maggie Example", phone_number: "5550100001", job_no: "P5569587",
  source: "10best Inbounds", received_at: "2026-12-28T18:00:00.000Z", matched_by: ["phone"], ...patch,
});
const filed = (result?: Partial<BookingLeadResult>, patch: Partial<BookingFiled> = {}): BookingFiled => ({
  bookingId: BOOKING_ID, reconciliationCaseId: null, replayed: false,
  ...(result ? { leadResult: { linked: false, reason: null, lead: null, suggestions: [], differences: [], ...result } } : {}),
  ...patch,
});

test("a sale is sent as the sheet writes it: only what was entered, matched by the server, Referral on its own route", () => {
  const sale = { book_date: "2026-12-29", job_no: "P5569699", customer_name: "Maggie Example", agent: "Maya", deposit_amount: 1020, merchant: "Elavon CC" };
  const cases: Array<[string, Partial<PreciseBookingDraft>, unknown]> = [
    ["required fields only", {}, { mode: "source", payload: { lead_type: "Auto", ...sale, binder_amount: 1020 } }],
    [
      "every optional field",
      { splitAgent: "Eli", source: "Main Site Forms", customerPhone: "555-010-0001", leadId: " LID-42 " },
      { mode: "source", payload: { lead_type: "Auto", ...sale, split_agent: "Eli", customer_phone: "555-010-0001", binder_amount: 1020, source_granularity_label: "Main Site Forms", lead_id: "LID-42" } },
    ],
    ["a binder larger than the deposit", { binder: "2000" }, { mode: "source", payload: { lead_type: "Auto", ...sale, binder_amount: 2000 } }],
    ["a referral never names a lead", { source: "referral", leadId: "LID-42" }, { mode: "referral", payload: { ...sale, total_binder_amount: 1020 } }],
  ];
  for (const [name, patch, request] of cases) assert.deepEqual(buildPreciseBooking(sheet(patch)), { ok: true, request }, name);
  assert.deepEqual([binderExceedsDeposit(sheet({ binder: "2000" })), binderExceedsDeposit(sheet())], [true, false]);
});

test("missing or unreadable fields are named plainly", () => {
  const cases: Array<[Partial<PreciseBookingDraft>, string[]]> = [
    [{ customerName: " ", jobNo: "" }, ["Enter the customer name.", "Enter the job number."]],
    [{ agent: "", merchant: "", bookDate: "" }, ["Choose the primary agent.", "Choose the merchant.", "Enter the book date."]],
    [{ binder: "", deposit: "about 500" }, ["Enter the binder as an amount, such as 1020 or $1,020.00.", "Enter the deposit as an amount, such as 650 or $650.00."]],
    [{ splitAgent: "Maya" }, ["Choose a different split agent."]],
  ];
  for (const [patch, errors] of cases) assert.deepEqual(buildPreciseBooking(sheet(patch)), { ok: false, errors });
});

test("links that carry a lead, a job or a phone fill the matching fields", () => {
  const draft = emptyPreciseBookingDraft("2026-12-29", new URLSearchParams("lead_type=CallLead&lead_id=abc&call_job_no=P1&call_phone_number=5550100001"));
  assert.deepEqual([draft.leadId, draft.jobNo, draft.customerPhone, draft.source], ["abc", "P1", "5550100001", ""]);
});

test("the source list is our active labels once each, in order, then Referral", () => {
  const company = (company_slug: string, active: boolean, labels: Array<[string, boolean]>) =>
    ({ company_slug, active, granularities: labels.map(([crm_label, on]) => ({ crm_label, active: on })) }) as unknown as LeadSourceCompany;
  const options = bookingSourceOptions([
    company("top10_leads", true, [["Top10 Inbounds", true], ["Top10 Old", false]]),
    company("tbm_leads", true, [["10best Inbounds", true], ["10Best Inbounds", true]]),
    company("closed", false, [["Closed Forms", true]]),
    company("referral", true, [["referral", true]]),
  ]);
  assert.deepEqual(options.map((option) => option.label), ["10Best Inbounds", "Top10 Inbounds", "Referral"]);
  assert.deepEqual(bookingSourceOptions(undefined).map((option) => option.value), ["referral"], "the form still works when the labels can't be read");
});

test("the result says the sale is saved, which lead it has or why it has none", () => {
  const owner = { referral: false, canLink: true };
  const facts = "(555) 010-0001 · 10best Inbounds · Received Dec 28, 2026 · Job P5569587";
  const later = "The sale is saved. You can link a lead later from the booking's page.";
  const cases: Array<[string, BookingFiled, Parameters<typeof bookingResultView>[1], { title: string; note: string | null; facts?: string; differences?: string[]; suggestions?: number }]> = [
    ["linked", filed({ linked: true, lead: lead() }), owner, { title: "Saved and linked to Maggie Example", note: null, facts }],
    [
      "linked with differences",
      filed({ linked: true, lead: lead(), differences: [{ field: "job_number", booking: "P1", lead: "P2" }, { field: "source", booking: "Top10 Inbounds", lead: "10best Inbounds" }] }),
      owner,
      { title: "Saved and linked to Maggie Example", note: null, facts, differences: ["Job number differs: booking P1, lead P2", "Source differs: booking Top10 Inbounds, lead 10best Inbounds"] },
    ],
    ["suggested", filed({ reason: "no_lead_found", suggestions: [lead()] }), owner, { title: "Saved without a lead, because no lead has this job number.", note: later, suggestions: 1 }],
    ["suggestion linked", filed({ reason: "no_lead_found", suggestions: [lead()] }), { ...owner, linkedNow: lead() }, { title: "Saved and linked to Maggie Example", note: null, facts }],
    ["not the Owner", filed({ reason: "lead_id_not_found" }), { referral: false, canLink: false }, { title: "Saved without a lead, because no lead has that Lead ID.", note: "The sale is saved. The Owner can link a lead later from the booking's page." }],
    ["unknown reason", filed({}), owner, { title: "Booking saved", note: later }],
    ["no lead result", filed(undefined, { replayed: true }), owner, { title: "Booking saved", note: "This booking was already saved by an earlier try." }],
    ["referral", filed(), { referral: true, canLink: true }, { title: "Referral booking saved", note: null }],
  ];
  for (const [name, saved, options, expected] of cases) {
    const view = bookingResultView(saved, options);
    // The year shows only when it is not the current one, so the check does not depend on the day it runs.
    assert.deepEqual(
      { ...view, facts: view.facts?.replace(/Dec 28(?!,)/, "Dec 28, 2026") ?? null, suggestions: view.suggestions.length },
      { title: expected.title, note: expected.note, facts: expected.facts ?? null, differences: expected.differences ?? [], warnings: [], suggestions: expected.suggestions ?? 0 },
      name,
    );
  }
  const warned = readBookingFileResponse(201, "Created", { ok: true, data: { booking: { _id: "b" }, warnings: ["The source was not saved", 7], lead_result: { linked: false } } });
  assert.deepEqual(bookingResultView(warned, owner).warnings, ["The source was not saved"]);
  for (const reason of NO_LEAD_REASONS) {
    const { title } = bookingResultView(filed({ reason }), owner);
    assert.match(title, /^Saved without a lead, because [a-z].+\.$/, reason);
    assert.doesNotMatch(title, /_|undefined/, reason);
  }
});

test("a suggestion is a quiet offer: only the Owner gets the button, and nothing shows without one", () => {
  const render = (role: "owner" | "admin", saved: BookingFiled) => {
    const result: ReactElement = createElement(BookingResult, { filed: saved, jobNo: "P1", referral: false, onAnother: () => {} });
    return renderToStaticMarkup(
      createElement(QueryClientProvider, { client: new QueryClient() }, DashboardRoleProvider({ role, children: result })),
    );
  };
  const suggested = filed({ reason: "no_lead_found", suggestions: [lead()] });
  const owner = render("owner", suggested);
  for (const text of ["Possible lead<", "Same phone number", "Link this lead: Maggie Example", `/bookings/${BOOKING_ID}`, "Record another booking"]) assert.ok(owner.includes(text), text);
  assert.doesNotMatch(owner, /role="(alert|dialog)"|type="(radio|checkbox)"/);
  assert.doesNotMatch(render("admin", suggested), /Link this lead/);
  assert.doesNotMatch(render("owner", filed({ reason: "no_lead_found" })), /Possible lead/);
});

test("a taken job number opens its booking; any other failure can be tried again", () => {
  const render = (error: Error) => renderToStaticMarkup(createElement(BookingFormFailure, { error, jobNo: "P5569699" }));
  const taken = render(new BookingRefusedError("Job number is taken", "job_number_taken", BOOKING_ID));
  assert.match(taken, /Job P5569699 already has a booking\./);
  assert.ok(taken.includes(`/bookings/${BOOKING_ID}`));
  assert.match(render(new Error("Failed to fetch")), /could not be saved.*won&#x27;t save it twice/);
});

test("Call desk Book this lead passes phone and job when present", () => {
  const withJob = getBookingQuery("call-leads", {
    phone_number: "5551234567",
    job_no: "JOB-99",
  });
  const params = new URLSearchParams(withJob);
  assert.equal(params.get("lead_type"), "CallLead");
  assert.equal(params.get("call_phone_number"), "5551234567");
  assert.equal(params.get("call_job_no"), "JOB-99");

  const phoneOnly = new URLSearchParams(
    getBookingQuery("call-leads", { phone_number: "5551234567" }),
  );
  assert.equal(phoneOnly.get("call_phone_number"), "5551234567");
  assert.equal(phoneOnly.get("call_job_no"), null);
});
