import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createAttemptKeys } from "../components/bookings/book-lead-model";
import {
  bookingChanges,
  confirmBookingBody,
  NO_CHANGE_PROBLEM,
  validateUpdate,
  draftAfterLeadChoice,
  finishAllocation,
  finishReviewRows,
  finishSubject,
  initialFinishDraft,
  matchReasonNeed,
  validateFinish,
  type FinishDraft,
  type FinishSubject,
} from "../components/intakes/finish-booking-model";
import { FinishReceiptStep, FinishSubjectCard, GranotReferenceCard } from "../components/intakes/finish-booking-sheet";
import { BookingFlowProgress } from "../components/records/booking-flow";
import { intakeOwnerCommandConflictCopy } from "../components/intakes/intake-copy";
import type { CaseFormCallPair, GranotLifecycleCandidateItem } from "../lib/api/granotLifecycle";

const CASE_JOB = "10856";
const candidate = (patch: Partial<GranotLifecycleCandidateItem> = {}): GranotLifecycleCandidateItem => ({
  lead_ref: { model: "FormLead", id: "64c0f47e4d8b0e6666666666" },
  customer_label: "Alex Parker",
  contact: { name: "Alex Parker", phone_number: "5550100001" },
  job_no: "10856",
  normalized_job_no: "10856",
  source: {},
  confidence: "high",
  reason_codes: [],
  match_method: "job_no",
  in_source_scope: true,
  eligibility: "eligible",
  suggested: true,
  requires_override_reason: false,
  ...patch,
});
const lead = (patch: Partial<GranotLifecycleCandidateItem> = {}): FinishSubject => ({ kind: "lead", lead: candidate(patch) });
const filled = (patch: Partial<FinishDraft> = {}): FinishDraft => ({
  bookDate: "2026-12-16",
  binder: "1850.01",
  deposit: "525",
  agentId: "agent-1",
  splitId: "",
  merchantId: "merchant-1",
  matchReason: "",
  ...patch,
});
const render = (element: ReactElement) => renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, element));
const SAVED = {
  id: "64c0f47e4d8b0e5555555555",
  normalized_job_no: "10850",
  job_no: "10850",
  book_date: "2026-12-14T00:00:00.000Z",
  customer_name: "Casey Miller",
  source: "tbm_leads",
  merchant: "Stripe",
  merchant_id: "merchant-2",
  deposit_amount: 600,
  total_binder_amount: 2760,
  agent_allocations: [{ agent_id: "agent-1", agent_name: "Maya", binder_amount: 2760 }],
  domain_revision: 3,
};

test("Granot never prefills: a new booking starts blank, a review starts from the saved booking", () => {
  assert.deepEqual(initialFinishDraft(null), { bookDate: "", binder: "", deposit: "", agentId: "", splitId: "", merchantId: "", matchReason: "" });
  assert.deepEqual(initialFinishDraft(null, "merchant-9").merchantId, "merchant-9", "only the last-used merchant is remembered");
  const review = initialFinishDraft(SAVED);
  assert.deepEqual([review.bookDate, review.binder, review.deposit, review.agentId, review.merchantId], ["2026-12-14", "2760", "600", "agent-1", "merchant-2"]);
  const html = render(createElement(GranotReferenceCard, { mode: "create", statement: { customer: {}, move: {}, money: { estimate: "$1,850.00" }, whatGranotCalledIt: "Booked" }, raw: null, booking: undefined }));
  assert.match(html, /Granot · Booked/);
  assert.match(html, /Reference only/);
  assert.match(html, /Enter the official binder and deposit below\./);
  assert.doesNotMatch(html, /use granot/i, "no Use Granot amounts action");
});

test("Change Lead keeps the draft: cancel changes nothing, a choice keeps every typed field", () => {
  const typed = filled({ matchReason: "Same phone, Granot merged two quotes" });
  const cases: Array<[string, string | undefined, string]> = [
    ["choice without a picker reason keeps the typed reason", undefined, typed.matchReason],
    ["an out-of-source reason from the picker becomes the match reason", "Customer called from a new number", "Customer called from a new number"],
  ];
  for (const [name, pickerReason, reason] of cases) {
    const next = draftAfterLeadChoice(typed, pickerReason);
    assert.deepEqual({ ...next, matchReason: "" }, { ...typed, matchReason: "" }, name);
    assert.equal(next.matchReason, reason, name);
  }
});

test("an out-of-source lead or a different job number needs a 10–500 character reason, sent with the booking", () => {
  const reason = "Granot merged the customer's two quotes";
  const cases: Array<[string, FinishSubject, string, { outOfScope: boolean; jobDiffers: boolean } | null, boolean]> = [
    ["same job, in source", lead(), "", null, true],
    ["different job, no reason", lead({ job_no: "10855", normalized_job_no: "10855" }), "", { outOfScope: false, jobDiffers: true }, false],
    ["different job with reason", lead({ job_no: "10855", normalized_job_no: "10855" }), reason, { outOfScope: false, jobDiffers: true }, true],
    ["same job, stray spaces", lead({ job_no: " 10856 ", normalized_job_no: undefined }), "", null, true],
    ["P-prefixed same job needs no reason", lead({ job_no: "P10856", normalized_job_no: "P10856" }), "", null, true],
    ["10-856 is another job, as the server normalizes it", lead({ job_no: "10-856", normalized_job_no: undefined }), reason, { outOfScope: false, jobDiffers: true }, true],
    ["out of source, too short", lead({ requires_override_reason: true }), "too short", { outOfScope: true, jobDiffers: false }, false],
    ["leadless needs no match reason (only a name)", { kind: "leadless" }, "", null, false],
  ];
  for (const [name, subject, matchReason, need, valid] of cases) {
    assert.deepEqual(matchReasonNeed(subject, CASE_JOB), need, name);
    const checked = validateFinish(subject, filled({ matchReason }), CASE_JOB);
    assert.equal(checked.errors.length === 0, valid, `${name}: ${checked.errors.join("; ")}`);
    if (checked.details) {
      const body = confirmBookingBody({ case_revision: 4 }, subject, filled({ matchReason }), checked.details, CASE_JOB);
      assert.equal("out_of_scope_override_reason" in body, need !== null, `${name}: reason sent only when needed`);
    }
  }
});

test("the split is in cents, the spare cent to the primary agent", () => {
  const cases: Array<[string, string | undefined, string | undefined, string]> = [
    ["1850.01", "Maya", "Eli", "Maya $925.01 · Eli $925.00"],
    ["1850", "Maya", undefined, "Maya $1,850.00"],
    ["0.03", "Maya", "Eli", "Maya $0.02 · Eli $0.01"],
    ["", "Maya", "Eli", "Choose an agent and enter the binder to see the split."],
  ];
  for (const [binder, agent, split, expected] of cases) assert.equal(finishAllocation(binder, agent, split), expected, binder);
});

test("filing reuses one replay key for the same body and takes a new one when the body changes", () => {
  const keys = createAttemptKeys((() => {
    let n = 0;
    return () => `key-${++n}`;
  })());
  const details = validateFinish(lead(), filled(), CASE_JOB).details!;
  const body = (revision: number) => JSON.stringify(confirmBookingBody({ case_revision: revision }, lead(), filled(), details, CASE_JOB));
  assert.equal(keys.keyFor(body(4)), "key-1");
  assert.equal(keys.keyFor(body(4)), "key-1", "a retry after a lost response reuses the key");
  assert.equal(keys.keyFor(body(5)), "key-2", "the case moved on: a new body, a new key");
});

test("No lead and Referral are explicit; with neither, nothing is filed", () => {
  const saved = render(createElement(FinishSubjectCard, {
    subject: { kind: "none" }, matchedBy: "none", searching: false, attachesSavedLead: true,
    canSearch: true, onChangeLead: () => {}, onNoLead: () => {},
  }));
  assert.match(saved, /Review the saved match/);
  assert.match(saved, /finish-change-lead/);
  assert.match(saved, /finish-no-lead/);
  const leadless = finishSubject("create", undefined, true);
  assert.equal(validateFinish(leadless, filled({ customerName: "  " }), CASE_JOB).details, undefined);
  assert.ok(validateFinish(leadless, filled({ customerName: "Taylor Reed" }), CASE_JOB).details);
  const cases: Array<[string, FinishSubject, boolean, string]> = [
    ["matched lead", finishSubject("create", candidate(), false), true, "Alex Parker"],
    ["No lead chosen", finishSubject("create", candidate(), true), false, "No lead attached"],
    ["referral case", finishSubject("referral", undefined, false), false, "Referral · No lead attached"],
    ["no match yet", finishSubject("create", undefined, false), false, "No lead chosen"],
  ];
  const named = filled({ customerName: "  Taylor Reed  " });
  for (const [name, subject, sendsLead, label] of cases) {
    assert.equal(finishReviewRows(subject, CASE_JOB, filled(), {})[0].value.includes(label), true, name);
    if (subject.kind === "none") {
      assert.deepEqual(validateFinish(subject, filled(), CASE_JOB).errors, ["Find the lead, or choose No lead."], name);
      continue;
    }
    const checked = validateFinish(subject, named, CASE_JOB);
    const request = confirmBookingBody({ case_revision: 1 }, subject, named, checked.details!, CASE_JOB);
    assert.equal("selected_lead" in request, sendsLead, name);
    assert.equal(request.customer_name, sendsLead ? undefined : "Taylor Reed", name);
    assert.equal(finishReviewRows(subject, CASE_JOB, named, {})[0].value.includes("Taylor Reed"), !sendsLead, name);
  }
});

test("No lead needs the customer's name for provenance; a Referral name stays optional (Owner 2026-12-19)", () => {
  const leadless = finishSubject("create", candidate(), true);
  assert.deepEqual(validateFinish(leadless, filled({ customerName: "  " }), CASE_JOB).errors, [
    "Enter the customer's name. With no lead attached, the name is how this booking is traced.",
  ]);
  assert.deepEqual(validateFinish(finishSubject("referral", undefined, false), filled(), CASE_JOB).errors, []);
});

test("a Form–Call pair credits the original Form by default with no match reason (Owner 2026-12-19)", () => {
  const pair: CaseFormCallPair = {
    recommended_lead: { lead_model: "FormLead", lead_id: "64c0f47e4d8b0e7777777777" },
    form: { lead_id: "64c0f47e4d8b0e7777777777", name: "Jordan Lee", phone_number: "5550100002", job_no: "10855", submitted_at: null },
    call: { lead_id: "64c0f47e4d8b0e8888888888", phone_number: "5550100002", job_no: CASE_JOB, called_at: null, form_fill: true },
    jobs_differ: true,
  };
  const subject = finishSubject("create", candidate({ lead_ref: { model: "CallLead", id: pair.call.lead_id } }), false, pair);
  assert.equal(subject.kind, "pair_form");
  assert.equal(matchReasonNeed(subject, CASE_JOB), null);
  const checked = validateFinish(subject, filled(), CASE_JOB);
  const body = confirmBookingBody({ case_revision: 2 }, subject, filled(), checked.details!, CASE_JOB);
  assert.deepEqual(body.selected_lead, pair.recommended_lead);
  assert.equal("out_of_scope_override_reason" in body, false);
  const rows = finishReviewRows(subject, CASE_JOB, filled(), {});
  assert.match(rows[0].value, /Jordan Lee · Original Form · Form job #10855/);
  assert.match(rows.find((row) => row.label === "Call")!.value, /Booked through the original Form/);
  assert.equal(finishSubject("create", candidate(), true, pair).kind, "leadless", "No lead still wins");
  const card = render(createElement(FinishSubjectCard, {
    subject, bookedJob: CASE_JOB, matchedBy: "vantage_matched", searching: false, canSearch: true, onChangeLead: () => {}, onNoLead: () => {},
  }));
  assert.match(card, /Original Form · same customer/);
  assert.match(card, /Second Granot job/);
  assert.match(card, /Use a different lead/);
});

test("the three steps and the receipt render", () => {
  const steps = (["details", "review", "receipt"] as const).map((step) => render(createElement(BookingFlowProgress, { step })));
  assert.match(steps[0], /aria-current="step"[^>]*><b>1<\/b>Details/);
  assert.match(steps[2], /aria-current="step"[^>]*><b>3<\/b>Receipt/);
  const subject = render(
    createElement(FinishSubjectCard, { subject: lead(), matchedBy: "vantage_matched", searching: false, canSearch: true, onChangeLead: () => {}, onNoLead: () => {} }),
  );
  assert.match(subject, /Change Lead/);
  assert.match(subject, /No lead/);
  assert.match(subject, /Job #10856/);
  const rows = finishReviewRows(lead(), CASE_JOB, filled({ splitId: "agent-2" }), { agent: "Maya", split: "Eli", merchant: "Stripe" });
  assert.deepEqual(rows.map((row) => row.label), ["Customer", "Granot job", "Book date", "Binder", "Deposit", "Agent allocation", "Merchant"]);
  assert.equal(rows[5].value, "Maya $925.01 · Eli $925.00");
  const receipt = render(
    createElement(FinishReceiptStep, {
      filed: { message: "Booking filed with the customer attached.", bookingId: SAVED.id, sheetSync: { mode: "queued", jobs: [] }, lead: { model: "FormLead", id: "64c0f47e4d8b0e6666666666" } },
      onClose: () => {},
    }),
  );
  assert.match(receipt, /Booking filed with the customer attached\./);
  assert.match(receipt, /No sheet change for this save/);
  assert.match(receipt, /Open booking/);
  assert.match(receipt, /Open lead/);
});

// ---- Chunk 5 · Granot review → updated booking -------------------------------------------------------------
const AGENT_NAMES: Record<string, string> = { "agent-1": "Maya", "agent-2": "Eli" };
const reviewNames = { agentName: (id: string) => AGENT_NAMES[id], merchantName: (id: string) => (id === "merchant-1" ? "Square" : "Stripe") };

test("a review lists every change old → new, and no change means nothing is saved", () => {
  const saved = initialFinishDraft(SAVED);
  const cases: Array<[string, Partial<FinishDraft>, string[]]> = [
    ["nothing changed", {}, []],
    ["binder", { binder: "2840" }, ["Binder: $2,760.00 → $2,840.00"]],
    ["same amount written differently", { binder: "2760.00" }, []],
    ["deposit and date", { deposit: "650", bookDate: "2026-12-15" }, ["Book date: 2026-12-14 → 2026-12-15", "Deposit: $600.00 → $650.00"]],
    ["split added", { splitId: "agent-2" }, ["Agents: Maya → Maya + Eli"]],
    ["merchant", { merchantId: "merchant-1" }, ["Merchant: Stripe → Square"]],
  ];
  for (const [name, patch, expected] of cases) {
    const draft = { ...saved, ...patch };
    const changes = bookingChanges(SAVED, draft, reviewNames);
    assert.deepEqual(changes.map((row) => `${row.field}: ${row.from} → ${row.to}`), expected, name);
    assert.deepEqual(validateUpdate(SAVED, draft, changes), expected.length ? [] : [NO_CHANGE_PROBLEM], name);
  }
});

test("a stale booking reloads and the diff is taken again against the new saved values", () => {
  const draft = { ...initialFinishDraft(SAVED), binder: "2840" };
  const reloaded = { ...SAVED, total_binder_amount: 2840, domain_revision: 4 };
  assert.equal(bookingChanges(SAVED, draft, reviewNames).length, 1, "before the reload: one change");
  const after = bookingChanges(reloaded, draft, reviewNames);
  assert.deepEqual(after, [], "someone already saved $2,840: nothing left to change");
  assert.deepEqual(validateUpdate(reloaded, draft, after), [NO_CHANGE_PROBLEM]);
  assert.match(intakeOwnerCommandConflictCopy("DOMAIN_REVISION_CONFLICT"), /Booking revision changed .*Review and submit again/);
  assert.match(intakeOwnerCommandConflictCopy("GRANOT_CASE_REVISION_CONFLICT"), /case revision .* changed/);
});

test("the review renders the saved booking summary, the change box and a cancellation receipt", () => {
  const summary = render(
    createElement(FinishSubjectCard, { subject: { kind: "existing" }, booking: SAVED, matchedBy: "none", searching: false, canSearch: false, onChangeLead: () => {}, onNoLead: () => {} }),
  );
  assert.match(summary, /Casey Miller/);
  assert.match(summary, /\$2,760\.00 binder · \$600\.00 deposit/);
  assert.match(summary, /Maya/);
  assert.doesNotMatch(summary, /Change Lead|No lead/);
  const card = render(createElement(GranotReferenceCard, { mode: "review", statement: { customer: {}, move: {}, money: { estimate: "$2,840.00" } }, raw: null, booking: SAVED }));
  assert.match(card, /Official booking · \$2,760 binder · \$600 deposit\. A release may be an edit\./);
  assert.match(card, /Edit the saved amounts manually if a change is needed\./);
  const rows = finishReviewRows({ kind: "existing" }, "10850", initialFinishDraft(SAVED), { agent: "Maya", merchant: "Stripe" }, "Casey Miller");
  assert.equal(rows[0].value, "Casey Miller");
  const receipt = render(
    createElement(FinishReceiptStep, {
      filed: { message: "Cancellation recorded.", bookingId: SAVED.id, cancellationId: "64c0f47e4d8b0e4444444444" },
      onClose: () => {},
    }),
  );
  assert.match(receipt, /Cancellation recorded\./);
  assert.match(receipt, /Open cancellation/);
  assert.match(receipt, /Open booking/);
});
