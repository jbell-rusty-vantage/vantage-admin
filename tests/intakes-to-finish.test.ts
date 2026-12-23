import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NoActionPanel } from "../components/intakes/no-action-panel";
import { ToFinishCard } from "../components/intakes/to-finish-card";
import { ToFinishRow } from "../components/intakes/to-finish-row";
import { GranotMessage, granotMessageRows, granotReadingGroups, humanizeKey } from "../components/intakes/granot-message";
import { parseToFinishUrl } from "../components/intakes/to-finish-page";
import { TO_FINISH_COPY } from "../components/intakes/to-finish-copy";
import {
  contactSyncChip,
  bookingsForTab,
  newBookingCount,
  finishedToday,
  finishModeOf,
  granotAgeLine,
  isFinishedToday,
  moneyText,
  moveMoneyLine,
  overrideReasonProblem,
  possibleCustomerCount,
  rememberedMerchantId,
  TO_FINISH_OPEN_FILTERS,
} from "../lib/api/bookingsToFinish";
import type { GranotLifecycleCaseListItem } from "../lib/api/granotLifecycle";

const NOW = new Date("2026-10-05T20:00:00Z");

const base: GranotLifecycleCaseListItem = {
  case_id: "case-1",
  kind: "booking",
  state: "open",
  mode: "create_missing_booking",
  sequence_number: 1,
  normalized_job_no: "5562365",
  job_no: "5562365",
  source: { id: "s1", label: "10best Inbounds" },
  customer_label: "Steve Dority",
  latest_action: "booked",
  evidence_count: 3,
  case_revision: 4,
  evidence_revision: 4,
  deterministic_booking: { present: false },
  opened_at: "2026-10-05T18:30:00Z",
  last_evidence_at: "2026-10-05T19:00:00Z",
};

const render = (item: GranotLifecycleCaseListItem) => renderToStaticMarkup(createElement(ToFinishCard, { item, now: NOW }));

test("the list read is the open booking cases, newest Granot evidence first", () => {
  assert.deepEqual(
    { kind: TO_FINISH_OPEN_FILTERS.kind, state: TO_FINISH_OPEN_FILTERS.state, sort: TO_FINISH_OPEN_FILTERS.sort, order: TO_FINISH_OPEN_FILTERS.order },
    { kind: "booking", state: "open", sort: "last_evidence_at", order: "desc" },
  );
});

test("a Finish card for a job with no Booking yet shows Finish and no No action button on its face", () => {
  const markup = render(base);
  assert.match(markup, /5562365/);
  assert.match(markup, /Steve Dority/);
  assert.match(markup, /10best Inbounds/);
  assert.match(markup, /Granot booked 1h ago/);
  assert.match(markup, /3 updates/);
  assert.equal((markup.match(/>Finish</g) ?? []).length, 1);
  assert.equal(markup.includes(">No action<"), false);
  assert.equal(markup.includes("No action for job"), false);
  assert.equal(render({ ...base, mode: "create_referral_booking" }).includes(">No action<"), false);
  assert.equal(markup.includes("finish-booking-no-action"), false);
  assert.equal(markup.includes("Two possible customers"), false);
  assert.equal(markup.includes("Intake"), false);
});

test("No action opens in place on a review card with the reasons, a note, Close with no action and Keep it", () => {
  const review = { ...base, mode: "review_existing_booking" as const, deterministic_booking: { present: true, id: "b1" } };
  const markup = renderToStaticMarkup(
    createElement(ToFinishCard, { item: review, now: NOW, noActionOpen: true, commandsEnabled: true, onToggleNoAction: () => undefined, onNoActionDone: () => undefined, invalidate: async () => undefined }),
  );
  assert.match(markup, /finish-booking-no-action/);
  assert.match(markup, /Close with no action/);
  assert.match(markup, /Already handled elsewhere/);
  assert.match(markup, /Keep it/);
  assert.match(markup, /aria-expanded="true"/);
  const off = renderToStaticMarkup(
    createElement(ToFinishCard, { item: review, now: NOW, noActionOpen: true, commandsEnabled: false, onToggleNoAction: () => undefined, onNoActionDone: () => undefined, invalidate: async () => undefined }),
  );
  assert.match(off, /not ready to close bookings/);
});

test("closing a job with no booking warns, needs a reason and never says the booking is valid", () => {
  const panel = (unfiled: boolean) => renderToStaticMarkup(
    createElement(NoActionPanel, { caseId: "c1", caseRevision: 1, commandsEnabled: true, unfiled, onFiled: () => undefined, invalidate: async () => undefined }),
  );
  assert.match(panel(true), /Vantage has no booking for this job/);
  assert.match(panel(true), /Choose a reason/);
  assert.match(panel(true), />Close without a booking<\/button>/);
  assert.equal(panel(true).includes("Booking is still valid"), false);
  assert.match(panel(false), /Booking is still valid/);
  assert.equal(panel(false).includes("no-action-unfiled"), false);
  assert.equal(panel(false).includes("crm-record__actions"), false, "Rows hides that class, and the panel's buttons with it");
  for (const mode of ["create_missing_booking", "create_referral_booking", "review_existing_booking"] as const) {
    const props = { item: { ...base, mode }, now: NOW, noActionOpen: true, commandsEnabled: true };
    for (const markup of [renderToStaticMarkup(createElement(ToFinishCard, props)), renderToStaticMarkup(createElement(ToFinishRow, props))]) {
      assert.equal(markup.includes("no-action-unfiled"), mode !== "review_existing_booking", mode);
    }
  }
});

test("the move and money line renders only when the case file summary arrives, with no placeholder when absent", () => {
  const line = moveMoneyLine({ origin: "Tucson, AZ", destination: "Sterling, VA", pickup: "2026-10-19", total_estimate: 1978, customer_payment: 578 }, NOW);
  assert.equal(line, "Tucson, AZ → Sterling, VA · pickup Oct 19 · Granot estimate $1,978 · paid $578");
  assert.equal(moveMoneyLine({ total_estimate: "$1,978.40" }, NOW), "Granot estimate $1,978.40");
  assert.equal(moveMoneyLine(undefined, NOW), "");
  assert.equal(moveMoneyLine({}, NOW), "");
  const withSummary = render({ ...base, case_file_summary: { origin: "Tucson, AZ", destination: "Sterling, VA", pickup: "2026-10-19", total_estimate: 1978, customer_payment: 578, rep: "AUSTIN" } });
  assert.match(withSummary, /Tucson, AZ → Sterling, VA/);
  assert.match(withSummary, /AUSTIN/);
  assert.equal(render(base).includes("to-finish-move-line"), false);
});

test("two possible customers shows the warning and only on create cases", () => {
  assert.equal(possibleCustomerCount({ customer_label: "Betty Raban / John Donahue" }), 2);
  assert.equal(possibleCustomerCount({ customer_label: "Steve Dority" }), 0);
  assert.equal(possibleCustomerCount({ customer_label: "Steve Dority", possible_customer_count: 2 }), 2);
  assert.equal(possibleCustomerCount({ customer_label: "A / B", possible_customer_count: 1 }), 0);
  assert.match(render({ ...base, customer_label: "Betty Raban / John Donahue" }), /Two possible customers · pick one/);
  assert.equal(render({ ...base, customer_label: "Betty Raban / John Donahue", mode: "review_existing_booking" }).includes("Two possible customers"), false);
});

test("a review case says Vantage already has a booking and offers No action and Review, not Finish", () => {
  const markup = render({ ...base, mode: "review_existing_booking", deterministic_booking: { present: true, id: "b1" } });
  assert.match(markup, /Vantage already has a booking for this job/);
  assert.match(markup, />Review</);
  assert.match(markup, />No action</);
  assert.equal(markup.includes(">Finish<"), false);
  assert.equal(finishModeOf("create_referral_booking"), "referral");
  assert.equal(finishModeOf("create_missing_booking"), "create");
  assert.equal(finishModeOf("review_existing_booking"), "review");
});

test("Granot age words follow the latest action", () => {
  assert.equal(granotAgeLine({ latest_action: "booked", last_evidence_at: "2026-10-05T19:00:00Z" }, NOW.getTime()), "Granot booked 1h ago");
  assert.equal(granotAgeLine({ latest_action: "release", last_evidence_at: "2026-10-05T19:25:00Z" }, NOW.getTime()), "Granot released 35m ago");
});

test("Finished today keeps only cases resolved on today's New York day", () => {
  const items = [
    { id: "a", resolved_at: "2026-10-05T14:00:00Z" },
    { id: "b", resolved_at: "2026-10-05T03:30:00Z" }, // 11:30 PM Oct 4 in New York
    { id: "c", resolved_at: "2026-10-06T03:30:00Z" }, // 11:30 PM Oct 5 in New York
    { id: "d", resolved_at: undefined },
  ];
  assert.deepEqual(finishedToday(items, NOW).map((item) => item.id), ["a", "c"]);
  assert.equal(isFinishedToday({ resolved_at: "garbage" }, NOW), false);
});

// 2026-10-06: the Use buttons and the suggested agent were removed at the Owner's ask (Granot's figures are facts, not
// recommendations), so their helper tests went with them; the merchant memory stays.

test("the override reason must be 10 to 500 characters once trimmed", () => {
  assert.ok(overrideReasonProblem(""));
  assert.ok(overrideReasonProblem("too short"));
  assert.ok(overrideReasonProblem("   123456789   "));
  assert.equal(overrideReasonProblem("1234567890"), undefined);
  assert.equal(overrideReasonProblem("x".repeat(500)), undefined);
  assert.ok(overrideReasonProblem("x".repeat(501)));
});

test("money reads as Granot wrote it, and absent stays blank", () => {
  assert.equal(moneyText("$1,978.40"), "$1,978.40");
  assert.equal(moneyText(undefined), "");
});

test("the merchant is remembered only while still active", () => {
  assert.equal(rememberedMerchantId([{ id: "m1", active: true }], "m1"), "m1");
  assert.equal(rememberedMerchantId([{ id: "m1", active: false }], "m1"), undefined);
  assert.equal(rememberedMerchantId([{ id: "m1" }], ""), undefined);
});

test("the Form submitted ⇄ Granot chip says same or differs, and is absent without a Granot contact", () => {
  const lead = { model: "FormLead" as const, id: "l1" };
  assert.equal(contactSyncChip({ lead_ref: lead }), undefined);
  assert.deepEqual(contactSyncChip({ lead_ref: lead, known_contacts: { form_submitted: {}, granot: { differs_from_ingested: false } } }), { state: "ok", text: "Matches form" });
  assert.deepEqual(contactSyncChip({ lead_ref: lead, known_contacts: { form_submitted: {}, granot: { differs_from_ingested: true } } }), { state: "warn", text: "Differs from form" });
  for (const changed of [false, true]) {
    const chip = contactSyncChip({
      lead_ref: { model: "CallLead", id: "l2" },
      known_contacts: { form_submitted: {}, granot: { differs_from_ingested: true, changed_since_match: changed } },
    });
    assert.deepEqual(chip, changed ? { state: "warn", text: "Updated in Granot" } : { state: "ok", text: "Granot contact" });
  }
});

test("the URL defaults to new bookings and preserves direct case links in either tab", () => {
  assert.deepEqual(parseToFinishUrl(new URLSearchParams("case=abc")), { caseId: "abc", tab: "new" });
  assert.deepEqual(parseToFinishUrl(new URLSearchParams("tab=cancellations&state=resolved")), { caseId: null, tab: "new" });
  assert.deepEqual(parseToFinishUrl(new URLSearchParams("case=%20")), { caseId: null, tab: "new" });
  assert.deepEqual(parseToFinishUrl(new URLSearchParams("tab=existing&case=abc")), { caseId: "abc", tab: "existing" });
  assert.equal(TO_FINISH_COPY.title, "Bookings to finish");
});

test("new bookings include missing and Referral Bookings; existing reviews keep Booked and Release updates", () => {
  const review = { ...base, case_id: "review", mode: "review_existing_booking", deterministic_booking: { present: true, id: "b1" } };
  const release = { ...review, case_id: "release", latest_action: "release" as const };
  const referral = { ...base, case_id: "referral", mode: "create_referral_booking" };
  const items = [release, base, review, referral];
  assert.deepEqual(bookingsForTab(items, "new"), [base, referral]);
  assert.deepEqual(bookingsForTab(items, "existing"), [release, review]);
  assert.equal(newBookingCount([
    { kind: "booking", mode: "create_missing_booking", count: 18 },
    { kind: "booking", mode: "create_referral_booking", count: 2 },
    { kind: "booking", mode: "review_existing_booking", count: 30 },
    { kind: "release", mode: "release", count: 4 },
  ]), 20);
});

test("the exact Granot message reads as labelled rows, never as JSON", () => {
  const rows = granotMessageRows({
    event_type: "Booked",
    job_no: "5562365",
    origin: { city: "Tucson", state: "AZ", zip: "" },
    tags: ["long distance", "priority"],
    password: "must-not-surface",
    estimatedCubicFeet: 540,
    empty: null,
  });
  assert.deepEqual(rows, [
    { label: "Event type", value: "Booked" },
    { label: "Job no", value: "5562365" },
    { label: "Origin · City", value: "Tucson" },
    { label: "Origin · State", value: "AZ" },
    { label: "Tags", value: "long distance, priority" },
    { label: "Estimated cubic feet", value: "540" },
  ]);
  assert.equal(humanizeKey("move_date_raw"), "Move date raw");
  const groups = granotReadingGroups({
    customer: { name: "Steve Dority", phone: "5205550142" },
    move: { from: "Tucson, AZ", to: "Sterling, VA" },
    money: { estimate: "1978.40" },
    whatGranotCalledIt: "Booked",
    granotPriority: "5",
  });
  assert.deepEqual(groups.map((group) => group.heading), ["Customer", "Move", "Money", "Granot details"]);
  assert.equal(groups[2]?.rows[0]?.value, "$1,978.40");
  const markup = renderToStaticMarkup(
    createElement(GranotMessage, { statement: { customer: {}, move: {}, money: {} }, raw: { event_type: "Booked", password: "x" } }),
  );
  assert.match(markup, /Every field Granot sent/);
  assert.match(markup, /Event type/);
  assert.doesNotMatch(markup, /<pre|[{}]|must-not-surface|<dt>Password/);
});

test("compact rows read Customer · Move · Granot and the next step for each kind of case", () => {
  const summary = { origin: "Miami, FL", destination: "Raleigh, NC", pickup: "2026-10-12", total_estimate: 1850 };
  const cases: Array<[string, Partial<GranotLifecycleCaseListItem> & { saved?: { binder: number; deposit: number } }, string[], string[]]> = [
    ["new booking", { case_file_summary: summary }, ["Steve Dority", "#5562365", "Miami, FL → Raleigh, NC", "Pickup 2026-10-12", "Estimate $1,850", "No booking yet", "Finish booking →"], ["Review →"]],
    ["review", { mode: "review_existing_booking" }, ["Booking on file", "Review →", "Move not sent"], ["Finish booking →"]],
    ["review with the saved amounts", { mode: "review_existing_booking", case_file_summary: { total_estimate: 2840 }, saved: { binder: 2760, deposit: 600 } }, ["Estimate $2,840", "$2,760 binder · $600 deposit", "Review →"], ["Booking on file"]],
    ["referral", { mode: "create_referral_booking" }, ["Referral · no lead", "Finish booking →"], ["Review →"]],
  ];
  for (const [name, patch, present, absent] of cases) {
    const { saved, ...item } = patch;
    const html = renderToStaticMarkup(createElement(ToFinishRow, { item: { ...base, ...item }, saved, now: NOW }));
    for (const text of present) assert.ok(html.includes(text.replace(/&/g, "&amp;")), `${name}: ${text}`);
    for (const text of absent) assert.ok(!html.includes(text), `${name}: no ${text}`);
  }
});
