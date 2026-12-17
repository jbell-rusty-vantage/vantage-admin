import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SheetWriteReceiptView } from "../components/records/sheet-write-receipt";
import type { RecordSheetStage, RecordSheetStatus, SheetJobRecord, SheetJobStatusRead } from "../lib/api/admin";
import { attachSaveSheetSync, parseSaveSheetSync, saveSheetSyncOf, type SaveSheetSync, type SaveSheetSyncJobRef } from "../lib/api/saveSheetSync";
import { combinedStage, nextReceiptPoll, receiptView, saveReceiptView } from "../lib/sheet-receipt";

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

// ---- Save receipts: the save names its jobs (`sheet_sync`) ------------------------------------------------
const JOB = "6b2374d4a7567f0a6c7a22ad";
const BOOKING = "507f1f77bcf86cd799439011";
const ref = (overrides: Partial<SaveSheetSyncJobRef> = {}): SaveSheetSyncJobRef =>
  ({ job_id: JOB, resource: "booking_chain", entity_model: "BookedLead", entity_id: BOOKING, coalesced: false, ...overrides });
const record = (kind: SheetJobRecord["record"], expected: string[], rows: SheetJobRecord["rows"] = [], removal = false): SheetJobRecord =>
  ({ record: kind, entity_model: "BookedLead", entity_id: BOOKING, found: !removal, removal, expected_tabs: expected, skip_reason: null, rows });
const row = (tab: string, rowNumber: number | null) =>
  ({ target: tab, tab_name: tab, status: rowNumber ? "synced" : "pending", row_number: rowNumber, last_synced_at: null });
const read = (stage: RecordSheetStage, records: SheetJobRecord[], extra: Partial<SheetJobStatusRead> = {}): SheetJobStatusRead => ({
  mode: "queued",
  jobs: [{ id: JOB, status: stage, stage, resource: "booking_chain", entity_model: "BookedLead", entity_id: BOOKING, attempts: 0, created_at: null, updated_at: null, last_error_at: null, records }],
  missing: [],
  ...extra,
});

test("a save's sheet_sync is validated, travels on the result under a symbol and is read back", () => {
  const cases: Array<[unknown, SaveSheetSync | undefined]> = [
    [{ mode: "queued", jobs: [ref({ coalesced: true })] }, { mode: "queued", jobs: [ref({ coalesced: true })] }],
    [{ mode: "queued", jobs: [], replayed: true }, { mode: "queued", jobs: [], replayed: true }],
    [{ mode: "legacy", jobs: [] }, { mode: "legacy", jobs: [] }],
    [{ mode: "queued", jobs: [{ ...ref(), job_id: "not-an-id" }] }, undefined],
    [{ mode: "queued", jobs: [{ ...ref(), resource: "drop_tables" }] }, undefined],
    [{ mode: "sometimes", jobs: [] }, undefined],
    [undefined, undefined],
  ];
  for (const [value, expected] of cases) {
    assert.deepEqual(parseSaveSheetSync(value), expected, JSON.stringify(value));
    const result = attachSaveSheetSync({ booking: {} }, { ok: true, sheet_sync: value });
    assert.deepEqual(saveSheetSyncOf(result), expected);
    assert.deepEqual(Object.keys(result), ["booking"], "the result's own fields are unchanged");
  }
});

test("save receipts follow the save's own jobs: no change, not tracked, joined, grouped rows, retired job", () => {
  const queued = (jobs: SaveSheetSyncJobRef[]): SaveSheetSync => ({ mode: "queued", jobs });
  const chain = [record("booking", ["Booked Deals"], [row("Booked Deals", 812)]), record("lead", ["Forms"], [row("Forms", null)])];
  const fallback = status("written", { targets: [{ record: "self", target: "booked_deals", tab_name: "Booked Deals", status: "synced", row_number: 77, last_synced_at: null }] });
  const cases: Array<[string, SaveSheetSync, SheetJobStatusRead | undefined, RecordSheetStatus | undefined, string, string[], string[]]> = [
    ["no change", queued([]), undefined, undefined, "No sheet change for this save", [], []],
    ["legacy mode", { mode: "legacy", jobs: [ref()] }, undefined, undefined, "Sheet write not tracked", [], []],
    ["sync off", { mode: "disabled", jobs: [] }, undefined, undefined, "Sheet sync is off", [], []],
    ["loading", queued([ref()]), undefined, undefined, "Checking the sheet job…", [], []],
    ["in process, joined", queued([ref({ coalesced: true })]), read("in_process", chain), undefined, "Writing to the sheet…",
      ["Booking · Booked Deals · Row 812", "Lead · Forms · waiting"], ["Joined a queued write"]],
    ["written", queued([ref()]), read("written", chain), undefined, "Written to the sheet", ["Booking · Booked Deals · Row 812", "Lead · Forms · waiting"], []],
    ["delete", queued([ref({ resource: "delete_booked_lead" })]), read("created", [record("booking", [], [], true)]), undefined, "Sheet job created",
      ["Booking · Removing its sheet rows"], []],
    ["retired job reads written from the record's rows", queued([ref()]), read("written", [], { jobs: [], missing: [JOB] }), fallback,
      "Written to the sheet", ["Booked Deals · Row 77"], []],
    ["server says not queued", queued([ref()]), read("written", chain, { mode: "legacy" }), undefined, "Sheet write not tracked", [], []],
  ];
  for (const [name, save, jobRead, record, headline, rows, notes] of cases) {
    const view = saveReceiptView(save, jobRead, false, record);
    assert.deepEqual([view.headline, view.rows, view.notes ?? []], [headline, rows, notes], name);
  }
  assert.equal(combinedStage(["written", "in_process", "not_tracked"]), "in_process", "the least finished job speaks for the save");
  assert.equal(combinedStage(["written", "failed"]), "failed");
  const html = renderToStaticMarkup(
    createElement(SheetWriteReceiptView, { view: saveReceiptView(queued([ref({ coalesced: true })]), read("written", chain), false), jobId: JOB }),
  );
  assert.match(html, /Joined a queued write/);
  assert.match(html, /Lead · Forms · waiting/);
});
