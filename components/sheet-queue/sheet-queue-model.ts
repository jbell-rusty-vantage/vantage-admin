/**
 * The read-only Sheet queue tab (Owner, December 17: a UI experience, no granular control). Pure helpers over the
 * server's sanitized queue read (`GET /api/v1/admin/sheet-sync/queue`): what each job writes, its state, and the
 * record it belongs to. A failure is a state; the server sends no error text.
 */
import { recordHref, type OfficialRecordType } from "@/components/operational/record-href";
import type { RecordSheetStage, SheetQueueJob, SheetQueueView } from "@/lib/api/admin";

export const SHEET_QUEUE_COPY = {
  title: "Sheet queue",
  subtitle: "Every sheet write the server has queued: what it writes, where it stands, and the record it belongs to. Read only; the sheet worker retries on its own.",
  views: { stuck:"Stuck", awaiting: "Waiting", failed: "Failed", synced: "Written" } as Record<SheetQueueView, string>,
  approx: (count: number) => `≈ ${count.toLocaleString("en-US")}`,
  columns: { what: "What it writes", state: "State", record: "Record", attempts: "Attempts", times: "Times" },
  empty: { stuck:"No jobs processing for over 15 minutes.", awaiting: "Nothing is waiting. Every queued write has finished.", failed: "No failed sheet writes.", synced: "No written jobs yet." } as Record<SheetQueueView, string>,
  notTracked: "The server writes sheets without tracked jobs right now, so this queue is not tracking writes.",
  loadFailed: "The sheet queue couldn't be read.",
  newer: "Newer",
  older: "Older",
  page: (page: number) => `Page ${page}`,
  openRecord: "Open record",
  removed: "Record removed",
  noRecordPage: "No record page",
  attempts: (count: number) => (count === 1 ? "1 attempt" : `${count} attempts`),
  queued: (when: string) => `Queued ${when}`,
  updated: (when: string) => `Updated ${when}`,
  failedAt: (when: string) => `Failed ${when}`,
  failureNote: "The record is saved. The worker retries failed writes; the Owner-gated retry comes with the security upgrade.",
} as const;

const WRITES: Record<string, string> = {
  source_lead: "Lead row",
  booked_lead: "Lead row (booked)",
  booking_chain: "Booking row and its lead",
  cancellation_chain: "Cancellation, its booking and lead",
  delete_source_lead: "Removing a lead's rows",
  delete_booked_lead: "Removing a booking's rows",
  delete_cancelled_lead: "Removing a cancellation's rows",
};

const RECORD_TYPE: Record<string, OfficialRecordType> = {
  FormLead: "form_lead",
  CallLead: "call_lead",
  BookedLead: "booked_lead",
  CancelledLead: "cancelled_lead",
};

const STATE: Record<RecordSheetStage, { label: string; tone: "ok" | "warn" | "bad" | "none" }> = {
  created: { label: "Waiting", tone: "warn" },
  in_process: { label: "Writing", tone: "warn" },
  written: { label: "Written", tone: "ok" },
  failed: { label: "Failed", tone: "bad" },
  not_tracked: { label: "Not tracked", tone: "none" },
};

/** What the job writes, in Owner words; an unknown resource reads as itself. */
export function queueJobWrites(job: Pick<SheetQueueJob, "resource">): string {
  return WRITES[job.resource] ?? job.resource;
}

/** The job's state chip. "Retrying" when a waiting job has already been attempted. */
export function queueJobState(job: Pick<SheetQueueJob, "stage" | "status" | "attempts">): { label: string; tone: "ok" | "warn" | "bad" | "none" } {
  if (job.stage === "created" && job.attempts > 0) return { label: "Retrying", tone: "warn" };
  return STATE[job.stage] ?? { label: job.status, tone: "none" };
}

/** The record page for the job, or null when the write removes the record (it no longer exists). */
export function queueJobRecordHref(job: Pick<SheetQueueJob, "removal" | "entity_model" | "entity_id">): string | null {
  if (job.removal) return null;
  return recordHref(RECORD_TYPE[job.entity_model], job.entity_id);
}

export function queueCountText(count: number, approximate: boolean): string {
  return approximate ? SHEET_QUEUE_COPY.approx(count) : count.toLocaleString("en-US");
}

export function parseQueueView(value: string | null | undefined): SheetQueueView {
  return value === "stuck" || value === "failed" || value === "synced" ? value : "awaiting";
}

export function parseQueuePage(value: string | null | undefined): number {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 && page <= 40 ? page : 1;
}
