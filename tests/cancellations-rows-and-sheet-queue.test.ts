import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CancellationRow } from "../components/cancellations/cancellation-row";
import { CANCELLATIONS_COPY } from "../components/cancellations/cancellations-copy";
import { SheetQueueBody } from "../components/sheet-queue/sheet-queue-page";
import { queueCountText } from "../components/sheet-queue/sheet-queue-model";
import { DensityToggle } from "../components/ui/crm/primitives";
import type { AdminRecord, SheetQueueJob, SheetQueueRead } from "../lib/api/admin";

const NOW = new Date("2026-12-17T18:00:00Z");
const BASE: AdminRecord = {
  _id: "507f1f77bcf86cd799439021",
  customer_name: "Maria Lopez",
  job_no: "5561200",
  cancel_date: "2026-12-16",
  cancelled_by: "Rusty",
  booked_lead: { _id: "507f1f77bcf86cd799439041", book_date: "2026-12-01" },
};

test("cancellation rows: refund, reason, recorded by and the red × with struck-through Booked", () => {
  const cases: Array<[string, Partial<AdminRecord>, RegExp[]]> = [
    ["refund 0 reads No refund", { refund_amount: 0, reason: "booked_with_competitor" }, [/data-refund="zero">No refund</, /Booked with competitor/]],
    ["no refund stays blank", { refund_amount: undefined, reason: "" }, [/data-refund="blank">—</, /No reason recorded/]],
    ["an amount and free-text reason", { refund_amount: 250, reason: "Moved the date to spring" }, [/data-refund="amount">\$250\.00</, /Moved the date to spring/]],
    ["no recorder", { refund_amount: 10, cancelled_by: "" }, [/Recorded by · unspecified/]],
  ];
  for (const [label, patch, expected] of cases) {
    const html = renderToStaticMarkup(createElement(CancellationRow, { item: { ...BASE, ...patch }, now: NOW }));
    assert.match(html, /crm-booktag crm-booktag--void[^>]*><svg[^]*<s>Booked<\/s>/, `${label}: red × with struck-through Booked`);
    for (const pattern of expected) assert.match(html, pattern, label);
  }
  assert.match(renderToStaticMarkup(createElement(CancellationRow, { item: { ...BASE, refund_amount: 10 }, now: NOW })), /Recorded by Rusty/);
});

test("the density toggle defaults Cancellations to rows and marks the chosen density", () => {
  assert.equal(CANCELLATIONS_COPY.defaultDensity, "compact");
  for (const value of ["compact", "comfortable"] as const) {
    const html = renderToStaticMarkup(createElement(DensityToggle, { value, onChange: () => {} }));
    assert.match(html, value === "compact" ? /aria-pressed="true"[^>]*>Rows/ : /aria-pressed="true"[^>]*>Cards/, value);
  }
});

test("the Sheet queue shows what each job writes, its state, its record and no error text", () => {
  const job = (patch: Partial<SheetQueueJob>): SheetQueueJob => ({
    id: "6b0000000000000000000001", status: "pending", stage: "created", resource: "booking_chain", removal: false, operation: null,
    entity_model: "BookedLead", entity_id: "b1", attempts: 0, due_at: null, created_at: "2026-12-17T17:50:00Z", updated_at: "2026-12-17T17:51:00Z", last_error_at: null, ...patch,
  });
  const read = (items: SheetQueueJob[], mode: SheetQueueRead["mode"] = "queued"): SheetQueueRead => ({ mode, view: "awaiting", counts: { awaiting: 1, failed: 1, synced: 9 }, page: 1, has_next_page: false, items });
  const cases: Array<[SheetQueueJob, RegExp[]]> = [
    [job({}), [/Booking row and its lead/, />Waiting</, /href="\/bookings\/b1"/, /0 attempts/]],
    [job({ status: "retrying", attempts: 2, resource: "source_lead", entity_model: "FormLead", entity_id: "f1" }), [/Lead row/, />Retrying</, /href="\/leads\/form\/f1"/]],
    [job({ status: "failed", stage: "failed", attempts: 8, last_error_at: "2026-12-17T16:00:00Z" }), [/>Failed</, /<small>Failed \d/, /8 attempts/]],
    [job({ status: "failed", stage: "failed", resource: "delete_booked_lead", removal: true }), [/Removing a booking&#x27;s rows|Removing a booking's rows/, /Record removed/]],
  ];
  for (const [item, expected] of cases) {
    const html = renderToStaticMarkup(createElement(SheetQueueBody, { read: read([item]), view: "awaiting", now: NOW }));
    for (const pattern of expected) assert.match(html, pattern, item.resource);
    assert.doesNotMatch(html, /last_error|lease|tombstone/);
  }
  assert.match(renderToStaticMarkup(createElement(SheetQueueBody, { read: read([job({})], "legacy"), view: "awaiting" })), /not tracking writes/);
  assert.match(renderToStaticMarkup(createElement(SheetQueueBody, { read: read([]), view: "failed" })), /No failed sheet writes/);
  assert.deepEqual([queueCountText(170957, true), queueCountText(3, false)], ["≈ 170,957", "3"]);
});
