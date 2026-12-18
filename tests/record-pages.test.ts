import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RecordTimeline } from "../components/records/record-timeline";
import { v2Page } from "./job-timeline-fixtures";
import { BookingRecordSections, bookingRecordTabs } from "../components/bookings/booking-record-page";
import { LeadBookingAction, LeadRecordSections, leadRecordTabs } from "../components/leads/lead-record-page";
import { bookingPageHref, leadPageHref } from "../components/operational/record-href";
import { listQuery, recordStep, recordStepLabel, tabFromPanel } from "../components/records/record-nav";
import { mergeLeadPages, tagLeadItems } from "../lib/api/leads";
import type { AdminRecord } from "../lib/api/admin";

const render = (element: ReactElement) => renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, element));
const LEAD: AdminRecord = {
  _id: "64c0f47e4d8b0e6666666666",
  name: "Alex Parker",
  phone_number: "5550100001",
  job_no: "5562401",
  pickup_city: "Miami",
  pickup_state: "FL",
  delivery_city: "Raleigh",
  delivery_state: "NC",
  quoted: 4280,
  sms_message_sent: true,
  sheet_sync: [{ tab_name: "Forms", status: "synced", row_number: 812 }],
};
const BOOKING: AdminRecord = {
  _id: "64c0f47e4d8b0e5555555555",
  customer_name: "Jordan Lee",
  job_no: "5562350",
  book_date: "2026-12-14",
  total_binder_amount: 2760,
  deposit_amount: 400,
  merchant: "Stripe",
  agent_allocations: [{ agent_name_snapshot: "Maya Lopez", binder_amount: 2760 }],
  lead_ref: "64c0f47e4d8b0e6666666666",
  lead_model: "FormLead",
  cancelled: { _id: "64c0f47e4d8b0e4444444444", cancel_date: "2026-12-16", refund_amount: 0, reason: "Customer changed plans" },
};

test("record tabs and sections keep the mockup's order, and the Owner alone gets Verify in Master Sheet", () => {
  assert.deepEqual(leadRecordTabs(LEAD, { canEdit: true }).map((tab) => tab.label), ["Overview", "Messages", "Job timeline", "Source & IDs", "Edit"]);
  assert.deepEqual(leadRecordTabs({ ...LEAD, duplicate: true }, { canEdit: true }).map((tab) => tab.key), ["overview", "messages", "timeline", "source"], "a duplicate is read only");
  assert.deepEqual(bookingRecordTabs({ canEdit: false }).map((tab) => tab.label), ["Overview", "Job timeline", "Source & IDs"]);
  const order = (html: string, ids: string[]) => ids.map((id) => html.indexOf(`data-testid="${id}"`));
  for (const [role, isOwner] of [["Owner", true], ["Admin", false]] as const) {
    const lead = render(createElement(LeadRecordSections, { record: LEAD, kind: "form", tab: "overview", isOwner, onTab: () => {} }));
    assert.ok(lead.includes("Start cancellation") && lead.indexOf("Start cancellation") < lead.indexOf("lead-record-move"));
    assert.match(lead, /Mark lead bad/);
    const positions = order(lead, ["lead-record-move", "lead-record-outreach", "lead-record-contact", "lead-record-verification"]);
    assert.ok(positions.every((at, index) => at > -1 && (index === 0 || at > positions[index - 1]!)), `${role}: lead Overview order`);
    assert.equal(lead.includes("Verify in Master Sheet"), isOwner, `${role}: lead verify`);
    const booking = render(createElement(BookingRecordSections, { record: BOOKING, tab: "overview", isOwner }));
    const boxes = order(booking, ["booking-record-booking", "booking-record-sales", "booking-record-cancellation", "booking-record-lead", "booking-record-sheet"]);
    assert.ok(boxes.every((at, index) => at > -1 && (index === 0 || at > boxes[index - 1]!)), `${role}: booking Overview order`);
    assert.equal(booking.includes("Verify in Master Sheet"), isOwner, `${role}: booking verify`);
    const ids = render(createElement(LeadRecordSections, { record: LEAD, kind: "form", tab: "source", isOwner, onTab: () => {} }));
    assert.match(ids, /<details class="rp-ids"><summary>Technical IDs<\/summary>/, `${role}: technical IDs behind a disclosure`);
  }
});

test("the lead's SMS reads sent, not sent or unknown, and unknown is never shown as unsent", () => {
  const cases: Array<[unknown, string, string]> = [
    [true, "sent", "SMS sent"],
    [false, "not_sent", "Not sent"],
    [undefined, "unknown", "SMS unknown"],
  ];
  for (const [sent, key, label] of cases) {
    const html = render(createElement(LeadRecordSections, { record: { ...LEAD, sms_message_sent: sent }, kind: "form", tab: "overview", isOwner: false, onTab: () => {} }));
    assert.match(html, new RegExp(`data-sms="${key}">${label}<`), String(sent));
    if (key === "unknown") assert.doesNotMatch(html, /data-sms="[a-z_]+">Not sent</);
  }
});

test("linked booking, cancellation and lead open their own records", () => {
  const lead = render(
    createElement(LeadRecordSections, {
      record: { ...LEAD, booked: { _id: BOOKING._id }, cancelled: { _id: "64c0f47e4d8b0e4444444444" } },
      kind: "form",
      tab: "overview",
      isOwner: false,
      onTab: () => {},
    }),
  );
  assert.match(lead, /href="\/bookings\/64c0f47e4d8b0e5555555555"/);
  assert.match(lead, /href="\/bookings\/cancellations\?record=64c0f47e4d8b0e4444444444"/);
  const booking = render(createElement(BookingRecordSections, { record: BOOKING, tab: "overview", isOwner: false }));
  assert.match(booking, /data-testid="booking-record-open-lead"[^>]*href="\/leads\/form\/64c0f47e4d8b0e6666666666"|href="\/leads\/form\/64c0f47e4d8b0e6666666666"[^>]*data-testid="booking-record-open-lead"/);
  assert.match(booking, /href="\/bookings\/cancellations\?record=64c0f47e4d8b0e4444444444"/);
  assert.match(booking, /\$0\.00 · No refund/, "a zero refund reads No refund");
});

test("← n / N → follows the merged form and call order, disables at the ends and crosses list pages", () => {
  const at = (minutesAgo: number) => new Date(Date.UTC(2026, 11, 17, 12, 0) - minutesAgo * 60_000).toISOString();
  const form = (id: string, minutesAgo: number) => ({ _id: id, timestamp: at(minutesAgo) });
  const formPage1 = tagLeadItems([form("f1", 1), form("f2", 4)], "form");
  const callPage1 = tagLeadItems([form("c1", 2), form("c2", 6)], "call");
  const keys = (items: ReturnType<typeof tagLeadItems>) => items.map((item) => `${item.__kind}:${item._id}`);
  // The form list has another page, so the merge stops at its last loaded lead (f2).
  const first = mergeLeadPages(formPage1, callPage1, { sort: "received_desc", formExhausted: false, callExhausted: true });
  assert.deepEqual(keys(first.items), ["form:f1", "call:c1", "form:f2"]);
  const start = recordStep(keys(first.items), "form:f1", { total: 5, canLoadMore: true });
  assert.deepEqual([start.prevId, start.nextId, recordStepLabel(start)], [null, "call:c1", "1 / 5"], "first: no ←");
  const edge = recordStep(keys(first.items), "form:f2", { total: 5, canLoadMore: true });
  assert.deepEqual([edge.nextId, edge.nextNeedsLoad], [null, true], "last loaded: → loads the next page");
  const formPage2 = tagLeadItems([form("f3", 5)], "form");
  const after = mergeLeadPages([...formPage1, ...formPage2], callPage1, { sort: "received_desc", formExhausted: true, callExhausted: true });
  assert.deepEqual(keys(after.items), ["form:f1", "call:c1", "form:f2", "form:f3", "call:c2"]);
  assert.equal(recordStep(keys(after.items), "form:f2", { total: 5, canLoadMore: false }).nextId, "form:f3", "crossed into page 2");
  const end = recordStep(keys(after.items), "call:c2", { total: 5, canLoadMore: false });
  assert.deepEqual([end.nextId, end.nextNeedsLoad, recordStepLabel(end)], [null, false, "5 / 5"], "last: no →");
  assert.equal(recordStepLabel(recordStep(["a", "b"], "b", { canLoadMore: true })), "2 / 2+", "unknown total reads as a lower bound");
});

test("old drawer deep links redirect to the record pages, keeping the list's filters", () => {
  const cases: Array<[string, (search: URLSearchParams) => string, string]> = [
    ["/leads?lead=x1&lk=call&panel=message&status=open&q=smith", (p) => leadPageHref(p.get("lk") as "call", p.get("lead")!, listQuery(p), tabFromPanel(p.get("panel"))), "/leads/call/x1?status=open&q=smith&tab=messages"],
    ["/leads?lead=x2&lk=form&panel=summary", (p) => leadPageHref("form", p.get("lead")!, listQuery(p), tabFromPanel(p.get("panel"))), "/leads/form/x2"],
    ["/bookings?record=b1&panel=production&status=active", (p) => bookingPageHref(p.get("record")!, listQuery(p), tabFromPanel(p.get("panel"))), "/bookings/b1?status=active&tab=edit"],
    ["/bookings?record=b2&panel=cancellation", (p) => bookingPageHref(p.get("record")!, listQuery(p), tabFromPanel(p.get("panel"))), "/bookings/b2?tab=cancellation"],
  ];
  for (const [from, redirect, to] of cases) {
    assert.equal(redirect(new URLSearchParams(from.split("?")[1])), to, from);
  }
});

test("record timeline shows newest milestones first and keeps full evidence available", () => {
  const html = render(createElement(RecordTimeline, { searched: true, loading: false, result: { status: "ok", page: v2Page } }));
  const first = v2Page.events[0]!;
  const last = v2Page.events.at(-1)!;
  assert.ok(html.includes(first.headline) && html.includes(last.headline));
  assert.ok(html.indexOf(last.headline) < html.indexOf(first.headline));
  assert.match(html, /Full timeline and supporting evidence/);
});

test("lead detail only offers booking for available calls and forms", () => {
  for (const kind of ["call", "form"] as const) {
    for (const flags of [{ booked: "booking-id" }, { booked: { _id: "booking-id" } }, { cancelled: "id" }, { duplicate: true }]) {
      assert.equal(render(createElement(LeadBookingAction, { record: { ...LEAD, ...flags }, kind })), "");
    }
    assert.match(render(createElement(LeadBookingAction, { record: { ...LEAD, booked: null, cancelled: null }, kind })), /Book this lead/);
  }
});
