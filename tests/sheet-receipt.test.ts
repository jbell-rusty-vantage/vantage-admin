import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SheetWriteReceiptView } from "../components/records/sheet-write-receipt";
import type { RecordSheetStatus } from "../lib/api/admin";
import { nextReceiptPoll, receiptView } from "../lib/sheet-receipt";

const status = (stage: RecordSheetStatus["stage"], extra: Partial<RecordSheetStatus> = {}): RecordSheetStatus => ({
  entity_model: "CancelledLead",
  entity_id: "507f1f77bcf86cd799439011",
  mode: "queued",
  stage,
  job: { id: "6b2374d4a7567f0a6c7a22ad", status: stage, resource: "cancellation_chain", attempts: 0, created_at: null, updated_at: null, last_error_at: null },
  targets: [],
  ...extra,
});

test("receipt polling backs off, stops once settled and stops for good after the watch window", () => {
  const cases: Array<[RecordSheetStatus["stage"] | undefined, number, boolean, number | null]> = [
    [undefined, 0, false, 2_000],
    ["created", 1, false, 3_000],
    ["in_process", 5, false, 20_000],
    ["in_process", 40, false, 30_000],
    ["created", 3, true, null],
    ["written", 2, false, null],
    ["failed", 2, false, null],
    ["not_tracked", 1, false, null],
  ];
  for (const [stage, polls, windowPassed, expected] of cases) {
    assert.equal(nextReceiptPoll(stage, polls, windowPassed), expected, `${stage} after ${polls}`);
  }
});

test("receipt stages read created → in process → written, and a slow write reads unknown, never failed", () => {
  const states = (view: ReturnType<typeof receiptView>) => view.steps.map((step) => step.state).join(",");
  const cases: Array<[RecordSheetStatus | undefined, boolean, string, string, string]> = [
    [undefined, false, "gray", "Checking the sheet job…", "done,active,waiting,waiting"],
    [status("created"), false, "blue", "Sheet job created", "done,done,waiting,waiting"],
    [status("in_process"), false, "blue", "Writing to the sheet…", "done,done,active,waiting"],
    [status("written"), false, "green", "Written to the sheet", "done,done,done,done"],
    [status("failed"), false, "red", "Sheet write failed", "done,done,waiting,failed"],
    [status("in_process"), true, "amber", "Sheet status unknown", "done,done,waiting,waiting"],
    [status("not_tracked", { job: null }), false, "gray", "No sheet job found", "done,waiting,waiting,waiting"],
    [status("not_tracked", { job: null, mode: "disabled" }), false, "gray", "Sheet sync is off", "done,waiting,waiting,waiting"],
  ];
  for (const [input, timedOut, tone, headline, stepStates] of cases) {
    const view = receiptView(input, timedOut);
    assert.deepEqual([view.tone, view.headline, states(view)], [tone, headline, stepStates], `${input?.stage ?? "loading"} timedOut=${timedOut}`);
  }
});

test("receipt shows stored rows, labels the booking's row and offers Verify row only when allowed", () => {
  const written = status("written", {
    targets: [
      { record: "self", target: "cancelled_deals", tab_name: "Cancelled Deals", status: "synced", row_number: 514, last_synced_at: null },
      { record: "booking", target: "booked_deals", tab_name: "Booked Deals", status: "pending", row_number: 4680, last_synced_at: null },
    ],
  });
  const render = (canVerify: boolean) =>
    renderToStaticMarkup(createElement(SheetWriteReceiptView, { view: receiptView(written, false), jobId: written.job!.id, canVerify }));
  const html = render(true);
  assert.match(html, /Cancelled Deals · Row 514/);
  assert.match(html, /Booking · Booked Deals · Row not recorded yet/);
  assert.match(html, /Job 7a22ad/);
  assert.match(html, /Verify row/);
  assert.doesNotMatch(render(false), /Verify row/);
});
