import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { leadSmsEvidence } from "../components/leads/lead-card-model";
import { LeadRow, LeadRowHeader } from "../components/leads/lead-row";
import { mockRecordsResponse } from "../lib/api/recordsMock";
import type { LeadItem } from "../lib/api/leads";

const NOW = new Date("2026-10-05T20:00:00Z");

const lead: LeadItem = {
  _id: "507f1f77bcf86cd799439011",
  __kind: "form",
  name: "Scarlette Stafford",
  timestamp: "2026-10-05T18:40:00Z",
  job_no: "P5563723",
  pickup_city: "Rancho Cordova",
  pickup_state: "CA",
  delivery_city: "Austin",
  delivery_state: "TX",
  move_date: "2026-10-29T00:00:00Z",
  quoted: 1978,
  granot_priority: 5,
  sms_message_sent: true,
  receiver_agent_name_snapshot: "Maya Torres",
  source_company_label_snapshot: "Top10 Forms",
  granot_contact_snapshot: { differs_from_ingested: true },
};

const row = (item: LeadItem, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(LeadRow, { item, now: NOW, ...props }));

test("lead SMS evidence keeps unknown distinct from not sent", () => {
  assert.equal(leadSmsEvidence({ sms_message_sent: true }).key, "sent");
  assert.equal(leadSmsEvidence({ sms_message_sent: false }).key, "not_sent");
  assert.equal(leadSmsEvidence({}).key, "unknown");
  assert.equal(leadSmsEvidence({ sms_message_sent: "yes" }).key, "unknown");
});

test("a compact lead row shows the five columns and its evidence", () => {
  const markup = row(lead);
  assert.match(markup, /data-testid="lead-card"/);
  assert.match(markup, /<b>Scarlette Stafford<\/b>/);
  assert.match(markup, /#P5563723 · Form/);
  assert.match(markup, /class="crm-prio">P5</);
  assert.match(markup, /Rancho Cordova, CA → Austin, TX/);
  assert.match(markup, /\$1,978/);
  assert.match(markup, /crm-sms--sent[^>]*>SMS sent/);
  assert.match(markup, /Maya Torres/);
  assert.match(markup, /Top10 Forms/);
  assert.match(markup, /Granot contact differs/);
  assert.doesNotMatch(markup, /crm-booktag/);
});

test("booked, cancelled and unassigned leads read correctly in a row", () => {
  const booked = row({ ...lead, booked: "booking-1", sms_message_sent: undefined, receiver_agent_name_snapshot: undefined });
  assert.match(booked, /class="crm-booktag">Booked</);
  assert.match(booked, /SMS unknown/);
  assert.match(booked, /Unassigned/);
  const cancelled = row({ ...lead, booked: "booking-1", cancelled: "cancel-1" });
  assert.match(cancelled, /crm-booktag--void/);
  assert.match(cancelled, /<s>Booked<\/s>/);
});

test("select mode adds a checkbox and the header gains its column", () => {
  const markup = row(lead, { selectMode: true, selected: true });
  assert.match(markup, /type="checkbox"[^>]*checked/);
  assert.match(markup, /data-selected="true"/);
  assert.match(renderToStaticMarkup(createElement(LeadRowHeader, { selectMode: true })), /crm-row--select/);
});

test("the local records mock lists fictional leads and bookings and refuses writes", () => {
  const forms = mockRecordsResponse({ method: "GET", path: "api/v1/admin/form-leads", now: NOW });
  assert.equal(forms?.status, 200);
  const items = (forms?.body as { data: { items: { _id: string; email?: string }[] } }).data.items;
  assert.ok(items.length > 0);
  assert.ok(items.every((item) => !item.email || item.email.endsWith("@example.test")));
  const detail = mockRecordsResponse({ method: "GET", path: "api/v1/admin/booked-leads/mock-booking-1", now: NOW });
  assert.equal(detail?.status, 200);
  assert.equal(mockRecordsResponse({ method: "PATCH", path: "api/v1/admin/form-leads/mock-form-1" })?.status, 405);
  assert.equal(mockRecordsResponse({ method: "GET", path: "api/v1/admin/sales-outreach/queue" }), null);
});

test("a compact booking row shows money, team and a cancelled binder struck through", async () => {
  const { BookingRow } = await import("../components/bookings/booking-row");
  const response = mockRecordsResponse({ method: "GET", path: "api/v1/admin/booked-leads", now: NOW });
  const items = (response?.body as { data: { items: Record<string, unknown>[] } }).data.items;
  const render = (id: string) =>
    renderToStaticMarkup(createElement(BookingRow, { item: items.find((item) => item._id === id)!, now: NOW }));
  const split = render("mock-booking-1");
  assert.match(split, /<b>Taylor Moss<\/b>/);
  assert.match(split, /#5562377 · GetMovers/);
  assert.match(split, /\$6,120\.00/);
  assert.match(split, /Deposit \$1,000\.00/);
  assert.match(split, /Ava Lewis · Maya Torres/);
  assert.match(split, /Master Booked · pending/);
  const cancelled = render("mock-booking-2");
  assert.match(cancelled, /data-cancelled="true"/);
  assert.match(cancelled, /crm-row__struck/);
  assert.match(cancelled, /Refund \$0\.00/);
});
