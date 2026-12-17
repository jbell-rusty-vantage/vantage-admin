import assert from "node:assert/strict";
import test from "node:test";
import { leadHref, recordHref } from "../components/operational/record-href";

test("recordHref opens the owning workspace with the record's panel open", () => {
  assert.equal(recordHref("form_lead", "abc123"), "/leads/form/abc123");
  assert.equal(recordHref("call_lead", "abc"), "/leads/call/abc");
  assert.equal(recordHref("booked_lead", "abc"), "/bookings/abc");
  assert.equal(recordHref("cancelled_lead", "abc"), "/bookings/cancellations?record=abc");
});

test("recordHref returns null for incomplete input and URL-encodes the id", () => {
  assert.equal(recordHref("form_lead", null), null);
  assert.equal(recordHref(undefined, "abc"), null);
  assert.equal(recordHref("form_lead", "a/b c"), "/leads/form/a%2Fb%20c");
  assert.equal(recordHref("booked_lead", "a/b c"), "/bookings/a%2Fb%20c");
});

test("leadHref carries the Duplicates chip and a panel tab", () => {
  assert.equal(leadHref("form", "x", { duplicate: true }), "/leads/form/x?show=duplicates");
  assert.equal(leadHref("call", "x", { panel: "message" }), "/leads/call/x?tab=messages");
});
