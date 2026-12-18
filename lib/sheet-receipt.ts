import type { RecordSheetStage, RecordSheetStatus, RecordSheetTarget, SheetJobRecord, SheetJobStatusRead } from "@/lib/api/admin";
import type { SaveSheetSync } from "@/lib/api/saveSheetSync";

/**
 * Sheet write receipt (Harbor Blue booking workflows): Saved in Vantage → Sheet job created → Sheet sync in
 * process → Written. "Written" means the worker finished; it does not prove the row's values. Verify row is a
 * separate on-demand Owner check, so following a receipt costs no Sheets quota.
 *
 * Polling is bounded: quick checks while the queue debounces, then slower ones, then stop. A receipt that
 * never settles reads as "unknown", never as failed.
 */
const POLL_DELAYS_MS = [2_000, 3_000, 5_000, 8_000, 13_000, 20_000] as const;
const SLOW_POLL_MS = 30_000;
export const RECEIPT_WATCH_WINDOW_MS = 5 * 60_000;

/** Delay before the next status read, or null to stop (settled, nothing to follow, or the watch window passed). */
export function nextReceiptPoll(stage: RecordSheetStage | undefined, polls: number, windowPassed: boolean): number | null {
  if (windowPassed || stage === "written" || stage === "failed" || stage === "not_tracked") return null;
  return POLL_DELAYS_MS[polls] ?? SLOW_POLL_MS;
}

export type ReceiptStepState = "done" | "active" | "failed" | "waiting";
export type ReceiptStep = { key: "saved" | "created" | "in_process" | "written"; label: string; state: ReceiptStepState };

export type ReceiptView = {
  tone: "green" | "blue" | "amber" | "red" | "gray";
  headline: string;
  detail: string;
  steps: ReceiptStep[];
  /** Tabs the record is stored on, with row numbers where the worker recorded them. */
  rows: string[];
  /** Extra facts about this save, e.g. that it joined a write already queued. */
  notes?: string[];
};

export const SHEET_RECEIPT_COPY = {
  steps: { saved: "Saved in Vantage", created: "Sheet job created", in_process: "Sheet sync in process", written: "Written to the sheet" },
  created: ["Sheet job created", "Waiting for the sheet worker."],
  in_process: ["Writing to the sheet…", "The sheet worker has this job."],
  written: ["Written to the sheet", "The write finished. A row check confirms where the row is."],
  failed: ["Sheet write failed", "The record is saved. No need to save again. See Systems for job details."],
  unknown: ["Sheet status unknown", "The write is still pending after five minutes. The record is saved. Check again later."],
  disabled: ["Sheet sync is off", "The record is saved. Sheet sync is turned off on the server."],
  untracked: ["No sheet job found", "The record is saved. This record has no tracked sheet write."],
  noChange: ["No sheet change for this save", "The record is saved. This save didn’t need a sheet write."],
  notTrackedMode: ["Sheet write not tracked", "The record is saved. The server writes sheets without a tracked job right now."],
  joined: "Joined a queued write",
  recordLabel: { booking: "Booking", lead: "Lead", cancellation: "Cancellation" } as Record<SheetJobRecord["record"], string>,
  waiting: (tab: string) => `${tab} · waiting`,
  removal: "Removing its sheet rows",
  jobs: (count: number) => `${count} sheet jobs`,
  loading: ["Checking the sheet job…", "The record is saved."],
  readFailed: "Couldn’t read the sheet job. The record is saved.",
  title: "Sheet sync",
  job: (id: string) => `Job ${id.slice(-6)}`,
  row: (tab: string, row: number | null) => (row ? `${tab} · Row ${row.toLocaleString("en-US")}` : `${tab} · Row not recorded yet`),
  bookingRow: (text: string) => `Booking · ${text}`,
  verify: "Verify row and linked fields",
  verifying: "Checking the sheet…",
  verifyNote: "Row presence alone doesn’t confirm each value.",
  verifyFailed: "The row check didn’t finish. The write is unaffected. Try again.",
  checkAgain: "Check again",
} as const;

const ORDER: ReceiptStep["key"][] = ["saved", "created", "in_process", "written"];

function steps(doneThrough: ReceiptStep["key"], mark?: { active?: ReceiptStep["key"]; failed?: ReceiptStep["key"] }): ReceiptStep[] {
  const doneAt = ORDER.indexOf(doneThrough);
  return ORDER.map((key, index) => ({
    key,
    label: SHEET_RECEIPT_COPY.steps[key],
    state: mark?.failed === key ? "failed" : mark?.active === key ? "active" : index <= doneAt ? "done" : "waiting",
  }));
}

function rowLines(targets: readonly RecordSheetTarget[]): string[] {
  return targets
    .filter((target) => target.tab_name)
    .map((target) => {
      const text = SHEET_RECEIPT_COPY.row(target.tab_name!, target.status === "synced" ? target.row_number : null);
      if (target.target?.startsWith("source_")) return "Source company · " + text;
      return target.record === "booking" ? SHEET_RECEIPT_COPY.bookingRow(text) : text;
    });
}

/** What the receipt shows for a status read. `timedOut` means the watch window passed without settling. */
export function receiptView(status: RecordSheetStatus | undefined, timedOut: boolean): ReceiptView {
  const copy = SHEET_RECEIPT_COPY;
  const view = (tone: ReceiptView["tone"], [headline, detail]: readonly [string, string], list: ReceiptStep[]): ReceiptView => ({
    tone,
    headline,
    detail,
    steps: list,
    rows: status ? rowLines(status.targets) : [],
  });
  if (!status) return view("gray", copy.loading, steps("saved", { active: "created" }));
  if (status.mode === "disabled") return view("gray", copy.disabled, steps("saved"));
  switch (status.stage) {
    case "written":
      return view("green", copy.written, steps("written"));
    case "failed":
      return view("red", copy.failed, steps("created", { failed: "written" }));
    case "in_process":
      return timedOut ? view("amber", copy.unknown, steps("created")) : view("blue", copy.in_process, steps("created", { active: "in_process" }));
    case "created":
      return timedOut ? view("amber", copy.unknown, steps("created")) : view("blue", copy.created, steps("created"));
    case "not_tracked":
      return view("gray", copy.untracked, steps("saved"));
  }
}

const STAGE_RANK: Record<RecordSheetStage, number> = { failed: 4, in_process: 3, created: 2, written: 1, not_tracked: 0 };

/** The stage a save's jobs add up to: the least finished job speaks for the save, a failure first. */
export function combinedStage(stages: readonly RecordSheetStage[]): RecordSheetStage {
  if (!stages.length) return "not_tracked";
  const tracked = stages.filter((stage) => stage !== "not_tracked");
  if (!tracked.length) return "not_tracked";
  return tracked.reduce((worst, stage) => (STAGE_RANK[stage] > STAGE_RANK[worst] ? stage : worst));
}

/**
 * One line per tab for each record the save's jobs write, grouped by record (Booking · Lead · Cancellation):
 * the stored row when the worker recorded it, otherwise "waiting" for each tab the record is expected on.
 */
export function jobRecordLines(records: readonly SheetJobRecord[]): string[] {
  const lines: string[] = [];
  for (const record of records) {
    const label = SHEET_RECEIPT_COPY.recordLabel[record.record];
    if (record.removal) {
      lines.push(`${label} · ${SHEET_RECEIPT_COPY.removal}`);
      continue;
    }
    const written = record.rows.filter((row) => !row.target?.startsWith("source_") && row.tab_name && record.expected_tabs.includes(row.tab_name) && row.status === "synced" && row.row_number);
    for (const source of record.rows.filter(row => row.target?.startsWith("source_"))) {
      lines.push(label+" · Source company · "+source.tab_name+" · "+(source.status ?? "No saved write status"));
    }
    const tabs = new Set(written.map((row) => row.tab_name!));
    for (const row of written) lines.push(`${label} · ${SHEET_RECEIPT_COPY.row(row.tab_name!, row.row_number)}`);
    for (const tab of record.expected_tabs) if (!tabs.has(tab)) lines.push(`${label} · ${SHEET_RECEIPT_COPY.waiting(tab)}`);
  }
  return [...new Set(lines)];
}

/**
 * Receipt for a save that named its jobs (`sheet_sync`). `read` is the job-status answer; a job missing from it
 * cannot establish delivery. `fallback` (the record's own status) supplies its rows.
 */
export function saveReceiptView(
  save: SaveSheetSync,
  read: SheetJobStatusRead | undefined,
  timedOut: boolean,
  fallback?: RecordSheetStatus,
): ReceiptView {
  const copy = SHEET_RECEIPT_COPY;
  const notes = save.jobs.some((job) => job.coalesced) ? [copy.joined] : [];
  const base = (tone: ReceiptView["tone"], [headline, detail]: readonly [string, string], list: ReceiptStep[], rows: string[] = []): ReceiptView =>
    ({ tone, headline, detail, steps: list, rows, notes });
  if (save.mode === "disabled") return base("gray", copy.disabled, steps("saved"));
  if (save.mode !== "queued") return base("gray", copy.notTrackedMode, steps("saved"));
  if (!save.jobs.length) return base("gray", copy.noChange, steps("saved"));
  if (!read) return base("gray", copy.loading, steps("saved", { active: "created" }));
  if (read.mode !== "queued") return base("gray", copy.notTrackedMode, steps("saved"));

  const found = save.jobs.map((ref) => read.jobs.find((job) => job.id === ref.job_id));
  const stages = found.map((job) => job?.stage ?? "not_tracked");
  const rows = [
    ...jobRecordLines(found.flatMap((job) => job?.records ?? [])),
    ...(found.some((job) => !job) && fallback ? rowLines(fallback.targets) : []),
  ];
  if (found.some(job => !job) && !stages.includes("failed")) {
    return base("gray", ["Job receipt unavailable", "Saved positions are historical. Verify fields to check current values."], steps("saved"), rows);
  }
  switch (combinedStage(stages)) {
    case "written":
      return base("green", copy.written, steps("written"), rows);
    case "failed":
      return base("red", copy.failed, steps("created", { failed: "written" }), rows);
    case "in_process":
      return timedOut ? base("amber", copy.unknown, steps("created"), rows) : base("blue", copy.in_process, steps("created", { active: "in_process" }), rows);
    case "created":
      return timedOut ? base("amber", copy.unknown, steps("created"), rows) : base("blue", copy.created, steps("created"), rows);
    case "not_tracked":
      return base("gray", copy.untracked, steps("saved"), rows);
  }
}

/** The receipt follows the save's own jobs unless the save named none it could (old server, or an unnamed replay). */
export function followsSaveJobs(save: SaveSheetSync | undefined): save is SaveSheetSync {
  return Boolean(save && !save.replayed);
}
