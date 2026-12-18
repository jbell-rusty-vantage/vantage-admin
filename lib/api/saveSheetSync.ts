/**
 * Save receipts: a dashboard write answers with the sheet jobs it created or joined (`sheet_sync` on the
 * server envelope, forwarded by the proxy). The write helpers attach it to their result under a symbol key,
 * so no result shape changes and nothing collides with a record's own `sheet_sync` rows.
 */
export type SaveSheetSyncEntityModel = "FormLead" | "CallLead" | "BookedLead" | "CancelledLead";
export type SaveSheetSyncResource =
  | "source_lead"
  | "booked_lead"
  | "booking_chain"
  | "cancellation_chain"
  | "delete_source_lead"
  | "delete_booked_lead"
  | "delete_cancelled_lead";

export type SaveSheetSyncJobRef = {
  job_id: string;
  resource: SaveSheetSyncResource;
  entity_model: SaveSheetSyncEntityModel;
  entity_id: string;
  /** The save joined a write that was already queued for the record. */
  coalesced: boolean;
};

export type SaveSheetSync = {
  mode: "queued" | "legacy" | "disabled";
  /** Empty: this save queued no sheet write. */
  jobs: SaveSheetSyncJobRef[];
  /** A replay whose original jobs could not be named: follow the record instead. */
  replayed?: true;
};

const OBJECT_ID = /^[a-f\d]{24}$/i;
const MODES = new Set(["queued", "legacy", "disabled"]);
const MODELS = new Set<string>(["FormLead", "CallLead", "BookedLead", "CancelledLead"]);
const RESOURCES = new Set<string>([
  "source_lead",
  "booked_lead",
  "booking_chain",
  "cancellation_chain",
  "delete_source_lead",
  "delete_booked_lead",
  "delete_cancelled_lead",
]);
/** A save names a handful of jobs; the status read takes at most ten. */
const MAX_JOBS = 10;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The validated `sheet_sync` field, or undefined when it is absent or malformed (then the receipt follows the record). */
export function parseSaveSheetSync(value: unknown): SaveSheetSync | undefined {
  if (!isRecord(value) || typeof value.mode !== "string" || !MODES.has(value.mode) || !Array.isArray(value.jobs)) return undefined;
  const jobs: SaveSheetSyncJobRef[] = [];
  for (const job of value.jobs.slice(0, MAX_JOBS)) {
    if (
      !isRecord(job) ||
      typeof job.job_id !== "string" || !OBJECT_ID.test(job.job_id) ||
      typeof job.entity_id !== "string" || !OBJECT_ID.test(job.entity_id) ||
      typeof job.resource !== "string" || !RESOURCES.has(job.resource) ||
      typeof job.entity_model !== "string" || !MODELS.has(job.entity_model)
    ) {
      return undefined;
    }
    jobs.push({
      job_id: job.job_id.toLowerCase(),
      resource: job.resource as SaveSheetSyncResource,
      entity_model: job.entity_model as SaveSheetSyncEntityModel,
      entity_id: job.entity_id.toLowerCase(),
      coalesced: job.coalesced === true,
    });
  }
  return { mode: value.mode as SaveSheetSync["mode"], jobs, ...(value.replayed === true ? { replayed: true as const } : {}) };
}

const SAVE_SHEET_SYNC = Symbol.for("vantage.admin.saveSheetSync");

/** Attaches the envelope's `sheet_sync` to an object result (no-op for anything else). */
export function attachSaveSheetSync<T>(data: T, envelope: unknown): T {
  const save = isRecord(envelope) ? parseSaveSheetSync(envelope.sheet_sync) : undefined;
  if (save && typeof window !== "undefined") window.dispatchEvent(new Event("record-saved"));
  if (save && isRecord(data)) (data as Record<symbol, unknown>)[SAVE_SHEET_SYNC] = save;
  return data;
}

/** The save receipt a write helper attached to its result, if the server sent one. */
export function saveSheetSyncOf(result: unknown): SaveSheetSync | undefined {
  return isRecord(result) ? ((result as Record<symbol, unknown>)[SAVE_SHEET_SYNC] as SaveSheetSync | undefined) : undefined;
}
