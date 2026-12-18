/**
 * Local preview only (OUTREACH_DESK_MOCK=desk): a fictional, read-only sheet queue for Bookings → Sheet queue.
 * Record ids match the fictional records in recordsMock.ts so the record links open.
 */
const QUEUE_PATH = /^\/?api\/v1\/admin\/sheet-sync\/queue$/;

type MockJob = { id: string; status: string; stage: string; resource: string; removal: boolean; entity_model: string; entity_id: string; attempts: number; minutesAgo: number; failed?: boolean };

const JOBS: MockJob[] = [
  { id: "6b0000000000000000000001", status: "pending", stage: "created", resource: "booking_chain", removal: false, entity_model: "BookedLead", entity_id: "mock-booking-1", attempts: 0, minutesAgo: 2 },
  { id: "6b0000000000000000000002", status: "retrying", stage: "created", resource: "source_lead", removal: false, entity_model: "FormLead", entity_id: "mock-form-1", attempts: 2, minutesAgo: 9 },
  { id: "6b0000000000000000000003", status: "processing", stage: "in_process", resource: "cancellation_chain", removal: false, entity_model: "CancelledLead", entity_id: "mock-cancel-1", attempts: 1, minutesAgo: 1 },
  { id: "6b0000000000000000000004", status: "failed", stage: "failed", resource: "booking_chain", removal: false, entity_model: "BookedLead", entity_id: "mock-booking-3", attempts: 8, minutesAgo: 95, failed: true },
  { id: "6b0000000000000000000005", status: "failed", stage: "failed", resource: "delete_booked_lead", removal: true, entity_model: "BookedLead", entity_id: "mock-gone-1", attempts: 8, minutesAgo: 240, failed: true },
  { id: "6b0000000000000000000006", status: "synced", stage: "written", resource: "source_lead", removal: false, entity_model: "CallLead", entity_id: "mock-call-2", attempts: 1, minutesAgo: 30 },
  { id: "6b0000000000000000000007", status: "synced", stage: "written", resource: "booking_chain", removal: false, entity_model: "BookedLead", entity_id: "mock-booking-2", attempts: 1, minutesAgo: 60 },
];
const VIEW: Record<string, string[]> = { stuck:[], awaiting: ["pending", "retrying", "processing"], failed: ["failed"], synced: ["synced"] };

export function mockSheetQueueResponse(input: { method: string; path: string; query: string; now?: Date }): { status: number; body: unknown } | null {
  if (!QUEUE_PATH.test(input.path) || input.method !== "GET") return null;
  const now = input.now ?? new Date();
  const params = new URLSearchParams(input.query);
  const view = params.get("view") === "stuck" || params.get("view") === "failed" || params.get("view") === "synced" ? params.get("view")! : "awaiting";
  const at = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const items = JOBS.filter((job) => VIEW[view]!.includes(job.status)).map((job) => ({
    id: job.id, status: job.status, stage: job.stage, resource: job.resource, removal: job.removal, operation: null,
    entity_model: job.entity_model, entity_id: job.entity_id, attempts: job.attempts,
    due_at: at(job.minutesAgo), created_at: at(job.minutesAgo + 1), updated_at: at(job.minutesAgo), last_error_at: job.failed ? at(job.minutesAgo) : null,
  }));
  return {
    status: 200,
    body: { ok: true, data: { mode: "queued", view, counts: { stuck:0, awaiting: 3, failed: 2, synced: 170957 }, approximate_counts: ["synced"], page: 1, has_next_page: view === "synced", items } },
  };
}
