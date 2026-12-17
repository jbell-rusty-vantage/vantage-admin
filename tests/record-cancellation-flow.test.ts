import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  CancellationDetailsStep,
  CancellationReceiptStep,
  CancellationReviewStep,
} from "../components/cancellations/record-cancellation-sheet";
import {
  buildCancellationPayload,
  cancellationOutcome,
  cancellationReviewRows,
} from "../components/cancellations/record-cancellation-model";
import { readCreateCancellationResponse } from "../lib/api/admin";

const BOOKING = "64c0f47e4d8b0e4444444444";
const EXISTING = "64c0f47e4d8b0e7777777777";
const draft = (patch: Partial<Record<"cancelDate" | "refund" | "reason" | "by" | "notes", string>> = {}) => ({
  bookingId: BOOKING,
  cancelDate: "2026-12-17",
  refund: "0",
  reason: "customer_cancelled",
  by: "",
  notes: "",
  ...patch,
});

const render = (element: ReactElement) =>
  renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, element));

test("cancellation draft: refund zero is a choice, blank is an error, and date and reason are required", () => {
  const cases: Array<[string, ReturnType<typeof draft>, number | string]> = [
    ["zero refund", draft({ refund: "0" }), 0],
    ["dollar refund", draft({ refund: "$1,250.5" }), 1250.5],
    ["blank refund", draft({ refund: "" }), "Refund must be a number"],
    ["negative refund", draft({ refund: "-5" }), "Refund must be a number"],
    ["no reason", draft({ reason: " " }), "Choose a reason."],
    ["no date", draft({ cancelDate: "" }), "Choose a date."],
  ];
  for (const [name, input, expected] of cases) {
    const built = buildCancellationPayload(input);
    if (typeof expected === "number") {
      assert.ok(built.ok, name);
      assert.equal(built.ok && built.payload.refund_amount, expected, name);
    } else {
      assert.ok(!built.ok && built.error.startsWith(expected), name);
    }
  }
  const built = buildCancellationPayload(draft({ by: " Rusty ", notes: " moved later " }));
  assert.deepEqual(built.ok && built.payload, {
    booked_lead: BOOKING,
    cancel_date: "2026-12-17",
    refund_amount: 0,
    reason: "customer_cancelled",
    cancelled_by: "Rusty",
    notes: "moved later",
  });
});

test("review rows show every value, with zero refund spelled out", () => {
  const built = buildCancellationPayload(draft());
  assert.ok(built.ok);
  const rows = cancellationReviewRows(built.payload, { customer: "Jordan Lee", deposit: "$650.00" });
  assert.deepEqual(
    rows.map((row) => `${row.label}: ${row.value}`),
    [
      "Customer: Jordan Lee",
      "Cancellation date: Thu, Dec 17, 2026",
      "Refund: $0.00 · no refund · Deposit was $650.00 (for reference)",
      "Reason: Customer cancelled",
      "Recorded by: Unspecified",
      "Notes: —",
    ],
  );
});

test("the repeat-cancellation 409 shows the existing cancellation only when it names the submitted booking", () => {
  const conflict = (body: Record<string, unknown>) => () => readCreateCancellationResponse(409, "Conflict", { ok: false, error: "Booked lead is already cancelled", ...body }, BOOKING);
  const cases: Array<[string, () => unknown, unknown]> = [
    ["created", () => readCreateCancellationResponse(201, "Created", { ok: true, data: { _id: "c1", booked_lead: BOOKING } }, BOOKING), { kind: "created", record: { _id: "c1", booked_lead: BOOKING } }],
    ["named, same booking", conflict({ existing_cancellation_id: EXISTING, booked_lead_id: BOOKING.toUpperCase() }), { kind: "already_recorded", cancellationId: EXISTING }],
    ["named, other booking", conflict({ existing_cancellation_id: EXISTING, booked_lead_id: "64c0f47e4d8b0e9999999999" }), Error],
    ["not named", conflict({}), Error],
    ["malformed id", conflict({ existing_cancellation_id: "nope", booked_lead_id: BOOKING }), Error],
    ["other 409", () => readCreateCancellationResponse(409, "Conflict", { ok: false, error: "A Referral Booking…" }, BOOKING), Error],
  ];
  for (const [name, run, expected] of cases) {
    if (expected === Error) assert.throws(run, Error, name);
    else assert.deepEqual(run(), expected, name);
  }
  assert.deepEqual(cancellationOutcome({ kind: "already_recorded", cancellationId: EXISTING }, BOOKING), { cancellationId: EXISTING, bookingId: BOOKING, alreadyRecorded: true });
  assert.deepEqual(cancellationOutcome({ kind: "created", record: { _id: "c1", booked_lead: { _id: BOOKING } } }, "other"), { cancellationId: "c1", bookingId: BOOKING, alreadyRecorded: false });
});

test("the three steps render: details fields, review copy, receipt with the sheet receipt and links", () => {
  const record = { _id: BOOKING, job_no: "10852", customer: { full_name: "Jordan Lee" }, total_binder_amount: 1850, deposit_amount: 650 };
  const details = render(
    createElement(CancellationDetailsStep, {
      record,
      draft: { cancelDate: "2026-12-17", refund: "", reason: "", notes: "", by: "" },
      onChange: () => {},
      byOptions: [{ value: "", label: "Choose who recorded it" }],
      error: null,
      onReview: () => {},
      onChangeBooking: () => {},
    }),
  );
  for (const text of ["Cancellation date", "Refund ($)", "Enter 0 when nothing was refunded", "Deposit was $650.00 (for reference)", "Customer cancelled", "Recorded by", "Notes (optional)", "Review cancellation →"]) {
    assert.ok(details.includes(text), `details: ${text}`);
  }

  const review = render(
    createElement(CancellationReviewStep, { rows: [{ label: "Refund", value: "$0.00 · no refund" }], error: "Network error", pending: false, onEdit: () => {}, onSubmit: () => {} }),
  );
  for (const text of ["Record the cancellation and queue both tabs in Master Booked.", "← Edit details", "Record cancellation", "Network error", "shows the saved cancellation"]) {
    assert.ok(review.includes(text), `review: ${text}`);
  }

  for (const alreadyRecorded of [false, true]) {
    const receipt = render(createElement(CancellationReceiptStep, { outcome: { cancellationId: EXISTING, bookingId: BOOKING, alreadyRecorded }, onAnother: () => {} }));
    assert.ok(receipt.includes(alreadyRecorded ? "This booking was already cancelled" : "Cancellation recorded"), `receipt title ${alreadyRecorded}`);
    assert.ok(receipt.includes('data-step="receipt"'));
    assert.ok(receipt.includes("sheet-receipt"), "sheet write receipt mounted");
    assert.ok(receipt.includes(`record=${EXISTING}`), "link to the cancellation");
    assert.ok(receipt.includes("Open the booking"));
  }
});
