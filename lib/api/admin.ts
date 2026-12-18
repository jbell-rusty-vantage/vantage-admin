"use client";

import { filtersToQueryString, type SerializableFilters } from "./filters";
import { attachSaveSheetSync, parseSaveSheetSync, type SaveSheetSync } from "./saveSheetSync";
import type {
  ApiResponse,
  GlobalSearchResponse,
  PaginatedResult,
} from "./types";

export type AdminResource =
  | "form-leads"
  | "call-leads"
  | "booked-leads"
  | "cancelled-leads";

/** The sheet-tracked model each Admin resource saves (for its sheet write receipt). */
export const RESOURCE_ENTITY_MODEL = {
  "form-leads": "FormLead",
  "call-leads": "CallLead",
  "booked-leads": "BookedLead",
  "cancelled-leads": "CancelledLead",
} as const satisfies Record<AdminResource, string>;

export type UiResource =
  | "form-leads"
  | "duplicate-form-leads"
  | "call-leads"
  | "duplicate-call-leads"
  | "bookings"
  | "cancellations";

export type AdminRecord = Record<string, unknown> & {
  _id?: string;
  id?: string;
};

export type AnalyticsReport =
  | "summary"
  | "revenue-trend"
  | "source-company-performance"
  | "agent-performance"
  | "booking-cancellation-ratio"
  | "source-company-funnel"
  | "cancellation-reasons"
  | "lead-source-performance"
  | "local-vs-long-distance"
  | "geographic-lanes"
  | "pickup-state-performance"
  | "delivery-state-performance"
  | "receiver-agent-performance"
  | "receiver-agent-trend"
  | "receiver-agent-source-breakdown"
  | "sms-successfully-sent-then-booked";

export type SourceGranularityMetricRow = Record<string, unknown> & {
  source_granularity_key?: string;
  source_granularity_label?: string;
  channel?: "form" | "call" | string | null;
};

export type SourceCompanyMetricRow<
  TGranularity extends SourceGranularityMetricRow = SourceGranularityMetricRow,
> = Record<string, unknown> & {
  source_company?: string;
  source_company_label?: string;
  granularities?: TGranularity[];
};

export type AnalyticsSourceGranularityRow = SourceGranularityMetricRow;

export type AnalyticsSourceCompanyRow =
  SourceCompanyMetricRow<AnalyticsSourceGranularityRow>;

export type AnalyticsResponse<TData extends Record<string, unknown> = Record<string, unknown>> = {
  report: AnalyticsReport;
  generated_at: string;
  data: TData;
};

export type OverviewLeadCostGranularityRow = SourceGranularityMetricRow & {
  lead_count?: number;
  total_lead_cost?: number;
  unresolved_cpl_count?: number;
};

export type OverviewLeadCostSourceRow =
  SourceCompanyMetricRow<OverviewLeadCostGranularityRow> & {
    lead_count?: number;
    total_lead_cost?: number;
    unresolved_cpl_count?: number;
  };

export type OverviewLeadCost = {
  total: number;
  by_source_company: OverviewLeadCostSourceRow[];
};

export type OverviewTotals = {
  total_binder_amount?: number;
  total_deposit_amount?: number;
  total_refund_amount?: number;
  bookings?: number;
  active_bookings?: number;
  cancelled_bookings?: number;
  cancellations?: number;
  total_leads?: number;
  form_leads?: number;
  call_leads?: number;
  booking_rate?: number;
  cancellation_rate?: number;
};

export type OverviewAgentRow = {
  agent_name?: string;
  bookings?: number;
  total_binder_amount?: number;
  total_deposit_amount?: number;
};

export type OverviewSourceGranularityRow = SourceGranularityMetricRow & {
  bookings?: number;
  total_deposit_amount?: number;
};

export type OverviewSourceRow =
  SourceCompanyMetricRow<OverviewSourceGranularityRow> & {
    bookings?: number;
    total_deposit_amount?: number;
  };

export type OverviewReportResponse = {
  generated_at: string;
  all_time: {
    totals: OverviewTotals;
    lead_cost: OverviewLeadCost | null;
    top_agents: OverviewAgentRow[];
  };
  last_7_days: {
    period: { from: string; to: string };
    totals: OverviewTotals;
    by_source_company: OverviewSourceRow[];
    lead_cost: OverviewLeadCost;
    top_agents: OverviewAgentRow[];
  } | null;
};

export type FilterCatalogCompany = {
  id: string;
  company_slug: string;
  owner_label: string;
  active: boolean;
};

export type FilterCatalogGranularity = {
  id: string;
  source_company_id: string;
  company_slug: string;
  company_owner_label: string;
  granularity_key: string;
  channel?: "form" | "call";
  owner_label: string;
  crm_label?: string;
  local?: "local" | "long_distance";
  active: boolean;
};

export type FilterCatalogAgent = {
  id: string;
  name: string;
  active: boolean;
};

export type FilterCatalogMerchant = {
  id: string;
  name: string;
  active: boolean;
};

export type FilterCatalog = {
  source_companies: FilterCatalogCompany[];
  source_granularities: FilterCatalogGranularity[];
  agents: FilterCatalogAgent[];
  merchants: FilterCatalogMerchant[];
};

export type AdminFacets = {
  catalog?: FilterCatalog;
  agents: string[];
  source_companies: string[];
  source_granularities?: string[];
  sources: string[];
  merchants: string[];
};

export type AdminTestimonial = {
  id: string;
  source: string;
  source_company?: string;
  reviewer_name: string;
  review_date: string;
  rating: number;
  review_text: string;
  business_response: {
    responded_at: string;
    text: string;
  } | null;
  published: boolean;
  featured: boolean;
  customer: {
    id: string;
    full_name: string;
    phone_number: string;
    email: string;
  } | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export const uiToAdminResource: Record<UiResource, AdminResource> = {
  "form-leads": "form-leads",
  "duplicate-form-leads": "form-leads",
  "call-leads": "call-leads",
  "duplicate-call-leads": "call-leads",
  bookings: "booked-leads",
  cancellations: "cancelled-leads",
};

function proxyUrl(path: string, filters?: SerializableFilters): string {
  const normalized = path.startsWith("/") ? path.slice(1) : path;
  return `/api/proxy/${normalized}${filters ? filtersToQueryString(filters) : ""}`;
}

/** HTML error pages (e.g. a 404 from a stale deployment) are not user-facing messages. */
function cleanErrorMessage(message: string | undefined, status: number, statusText: string): string {
  const trimmed = message?.trim() ?? "";
  if (trimmed.includes("EMPLOYEE_BOOKING_AUTO_MATCH_RULES")) {
    return "Automatic lead matching is unavailable. Check Bookings for this job number before retrying. If it is missing, contact an administrator.";
  }
  if (!trimmed || trimmed.startsWith("<!DOCTYPE") || trimmed.startsWith("<html")) {
    return `Request failed (${status}${statusText ? ` ${statusText}` : ""}).`;
  }
  return trimmed;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  let payload: ApiResponse<T> | undefined;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    payload = undefined;
  }

  if (!response.ok || !payload || !payload.ok) {
    const rawMessage = payload && !payload.ok ? payload.error : response.statusText;
    throw new Error(cleanErrorMessage(rawMessage, response.status, response.statusText));
  }

  return attachSaveSheetSync(payload.data, payload);
}

export function getRecordId(record: AdminRecord): string {
  const value = record._id ?? record.id;
  return typeof value === "string" ? value : "";
}

export async function fetchAdminList<TRecord extends AdminRecord>(
  resource: AdminResource,
  filters: SerializableFilters,
): Promise<PaginatedResult<TRecord>> {
  return requestJson<PaginatedResult<TRecord>>(proxyUrl(`api/v1/admin/${resource}`, filters));
}

export async function fetchAdminDetail<TRecord extends AdminRecord>(
  resource: AdminResource,
  id: string,
  filters?: SerializableFilters,
): Promise<TRecord> {
  return requestJson<TRecord>(
    proxyUrl(`api/v1/admin/${resource}/${encodeURIComponent(id)}`, filters),
  );
}

export async function updateProductionRecord<TRecord extends AdminRecord>(
  resource: AdminResource,
  id: string,
  body: Record<string, unknown>,
): Promise<TRecord> {
  return requestJson<TRecord>(proxyUrl(`api/v1/${resource}/${encodeURIComponent(id)}`), {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export async function updateFormLeadBadLead<TRecord extends AdminRecord>(
  id: string,
  badLead: string | null,
): Promise<TRecord> {
  return updateProductionRecord<TRecord>("form-leads", id, {
    bad_lead: badLead,
  });
}

export async function updateLeadNoSync<TRecord extends AdminRecord>(
  resource: "form-leads" | "call-leads",
  id: string,
  no_sync: boolean,
): Promise<TRecord> {
  return updateProductionRecord<TRecord>(resource, id, {
    no_sync,
  });
}

export type CreateFormLeadResult = {
  lead: AdminRecord;
  sheet_sync_status?: string;
  crm_sync_status?: string;
  crm_company_label?: string;
  messaging_status?: string;
};

export async function createFormLead(body: Record<string, unknown>): Promise<CreateFormLeadResult> {
  return requestJson<CreateFormLeadResult>(proxyUrl("api/v1/form-leads"), {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export type OwnerBookingCreateResult = {
  booking?: unknown;
  message?: string;
  warnings?: unknown;
  total_binder_amount?: number;
  reconciliation_case_id?: string;
};

export async function createBookingFromSource(body: Record<string, unknown>) {
  return requestJson<OwnerBookingCreateResult>(proxyUrl("api/v1/booked-leads/from-source"), {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function createReferralBooking(body: Record<string, unknown>) {
  return requestJson<OwnerBookingCreateResult>(proxyUrl("api/v1/referral-bookings"), {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function createLeadlessBooking(body: Record<string, unknown>) {
  return requestJson<OwnerBookingCreateResult>(proxyUrl("api/v1/leadless-bookings"), {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** The three ways Book lead files: from a lead, explicitly leadless, or explicitly a referral. */
export type BookingFileMode = "source" | "leadless" | "referral";

export type BookingFiled = {
  bookingId: string | null;
  reconciliationCaseId: string | null;
  /** The server answered a retry with the booking an earlier attempt created. */
  replayed: boolean;
  /** The sheet jobs this save queued, when the server named them. */
  sheetSync?: SaveSheetSync;
};

/** A refused booking (server 409 with a reason): already booked, cancelled, duplicate or a taken job number. */
export class BookingRefusedError extends Error {
  readonly reason: string | null;
  readonly existingBookingId: string | null;
  constructor(message: string, reason: string | null, existingBookingId: string | null) {
    super(message);
    this.name = "BookingRefusedError";
    this.reason = reason;
    this.existingBookingId = existingBookingId;
  }
}

const RECORD_ID = /^[a-f0-9]{24}$/i;

/** Reads the proxy's answer to a booking create; pure, so the refusal and replay handling is tested without fetch. */
export function readBookingFileResponse(status: number, statusText: string, payload: unknown): BookingFiled {
  const body = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : undefined;
  if (status >= 200 && status < 300 && body?.ok === true) {
    const data = body.data && typeof body.data === "object" ? (body.data as Record<string, unknown>) : {};
    const booking = data.booking && typeof data.booking === "object" ? (data.booking as Record<string, unknown>) : data;
    const id = booking._id ?? booking.id;
    const caseId = data.reconciliation_case_id;
    return {
      bookingId: typeof id === "string" && id.trim() ? id.trim() : null,
      reconciliationCaseId: typeof caseId === "string" && caseId.trim() ? caseId.trim() : null,
      replayed: data.replayed === true,
      ...(parseSaveSheetSync(body.sheet_sync) ? { sheetSync: parseSaveSheetSync(body.sheet_sync) } : {}),
    };
  }
  const message = cleanErrorMessage(typeof body?.error === "string" ? body.error : statusText, status, statusText);
  if (status === 409) {
    const reason = typeof body?.reason === "string" ? body.reason : null;
    const existing = typeof body?.existing_booking_id === "string" && RECORD_ID.test(body.existing_booking_id) ? body.existing_booking_id : null;
    throw new BookingRefusedError(message, reason, existing);
  }
  throw new Error(message);
}

const BOOKING_FILE_PATH: Record<BookingFileMode, string> = {
  source: "api/v1/booked-leads/from-source",
  leadless: "api/v1/leadless-bookings",
  referral: "api/v1/referral-bookings",
};

export async function fileBooking(mode: BookingFileMode, body: Record<string, unknown>): Promise<BookingFiled> {
  const response = await fetch(proxyUrl(BOOKING_FILE_PATH[mode]), {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }
  return readBookingFileResponse(response.status, response.statusText, payload);
}

/**
 * What Record cancellation got back. `already_recorded` is the server's 409 for a booking that already has a
 * cancellation (for example a repeat submit after a lost response): it names that cancellation, so the flow shows it
 * instead of an error. It does not say who recorded it.
 */
export type CreateCancellationResult =
  | { kind: "created"; record: AdminRecord; sheetSync?: SaveSheetSync }
  | { kind: "already_recorded"; cancellationId: string };

/**
 * Reads the proxy's answer to `POST cancelled-leads`; pure, so the 409 handling is tested without fetch. The 409 counts
 * as "already recorded" only when it names a cancellation and the booking it is about is the one that was submitted.
 */
export function readCreateCancellationResponse(
  status: number,
  statusText: string,
  payload: unknown,
  submittedBookingId: string,
): CreateCancellationResult {
  const body = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : undefined;
  if (status >= 200 && status < 300 && body?.ok === true) {
    const data = body.data;
    const sheetSync = parseSaveSheetSync(body.sheet_sync);
    return { kind: "created", record: data && typeof data === "object" ? (data as AdminRecord) : {}, ...(sheetSync ? { sheetSync } : {}) };
  }
  const existing = body?.existing_cancellation_id;
  const aboutBooking = body?.booked_lead_id;
  if (
    status === 409 &&
    typeof existing === "string" &&
    /^[a-f0-9]{24}$/i.test(existing) &&
    typeof aboutBooking === "string" &&
    aboutBooking.toLowerCase() === submittedBookingId.trim().toLowerCase()
  ) {
    return { kind: "already_recorded", cancellationId: existing };
  }
  const raw = typeof body?.error === "string" ? body.error : statusText;
  throw new Error(cleanErrorMessage(raw, status, statusText));
}

export async function createCancellation(body: { booked_lead: string } & Record<string, unknown>): Promise<CreateCancellationResult> {
  const response = await fetch(proxyUrl("api/v1/cancelled-leads"), {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }
  return readCreateCancellationResponse(response.status, response.statusText, payload, body.booked_lead);
}

/** A delete asked for its save receipt (`sheet_receipt=true`); a server without it answers 204 and no receipt. */
async function requestDeleteReceipt(url: string): Promise<SaveSheetSync | undefined> {
  const response = await fetch(url, { method: "DELETE", credentials: "include" });
  let payload: unknown;
  try {
    payload = response.status === 204 ? undefined : await response.json();
  } catch {
    payload = undefined;
  }
  const body = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : undefined;
  if (!response.ok || (body && body.ok === false)) {
    const raw = typeof body?.error === "string" ? body.error : response.statusText;
    throw new Error(cleanErrorMessage(raw, response.status, response.statusText));
  }
  return parseSaveSheetSync(body?.sheet_sync);
}

export async function deleteBookedLead(id: string, options: { cascade?: boolean } = {}): Promise<SaveSheetSync | undefined> {
  return requestDeleteReceipt(
    proxyUrl(`api/v1/booked-leads/${encodeURIComponent(id)}`, {
      ...(options.cascade ? { cascade: "true" } : {}),
      sheet_receipt: "true",
    }),
  );
}

export async function deleteCancelledLead(id: string): Promise<SaveSheetSync | undefined> {
  return requestDeleteReceipt(proxyUrl(`api/v1/cancelled-leads/${encodeURIComponent(id)}`, { sheet_receipt: "true" }));
}

export async function fetchGlobalSearch(filters: SerializableFilters): Promise<GlobalSearchResponse> {
  return requestJson<GlobalSearchResponse>(proxyUrl("api/v1/admin/search", filters));
}

export async function fetchAdminFacets(): Promise<AdminFacets> {
  return requestJson<AdminFacets>(proxyUrl("api/v1/admin/facets"));
}

export async function fetchAdminTestimonials(
  filters: SerializableFilters,
): Promise<PaginatedResult<AdminTestimonial>> {
  return requestJson<PaginatedResult<AdminTestimonial>>(
    proxyUrl("api/v1/admin/testimonials", filters),
  );
}

export async function fetchAdminTestimonialReviewerNames(): Promise<string[]> {
  return requestJson<string[]>(proxyUrl("api/v1/admin/testimonials/reviewer-names"));
}

export async function fetchOverviewReport(): Promise<OverviewReportResponse> {
  return requestJson<OverviewReportResponse>(proxyUrl("api/v1/admin/analytics/overview"));
}

export async function fetchAnalyticsReport(
  report: AnalyticsReport,
  filters: SerializableFilters,
): Promise<AnalyticsResponse> {
  return requestJson<AnalyticsResponse>(proxyUrl(`api/v1/admin/analytics/${report}`, filters));
}

export function adminExportUrl(resource: AdminResource, filters: SerializableFilters): string {
  return proxyUrl(`api/v1/admin/exports/${resource}.csv`, filters);
}

export function analyticsExportUrl(report: AnalyticsReport, filters: SerializableFilters): string {
  return proxyUrl(`api/v1/admin/exports/analytics/${report}.csv`, filters);
}

export type SheetContainsEntityModel = "FormLead" | "CallLead" | "BookedLead" | "CancelledLead";

export type SheetContainsVerdict =
  | "found"
  | "missing"
  | "wrong_tab"
  | "not_expected"
  | "not_found";

export type SheetContainsEvidenceCell = {
  header: string;
  value: string;
};

export type SheetContainsLocation = {
  workbook: string;
  workbook_key: string;
  spreadsheet_id: string;
  tab_name: string;
  target: string;
  role: "expected" | "sibling";
  row_number: number;
  gid?: number;
  sheet_url?: string;
  evidence: SheetContainsEvidenceCell[];
};

export type FieldTarget = {
  model: SheetContainsEntityModel; id: string; workbook: string; tab: string; rows: number[]; fields: string[];
  saved?: string; status: "Verified" | "Skipped" | "Unavailable" | "Missing" | "Duplicate" | "Misplaced" | "Mismatch";
};
export type FieldResult = { id: string; entity_model: SheetContainsEntityModel; outcome: "Verified" | "Skipped" | "Issues"; targets: FieldTarget[] };
export function verifySheetFields(body: { entity_model: SheetContainsEntityModel; ids: string[] }) {
  return requestJson<{ checked_at: string; items: FieldResult[] }>(proxyUrl("api/v1/admin/sheet-sync/verify"), {
    method: "POST", body: JSON.stringify(body),
  });
}

export type SheetContainsItem = {
  live?: FieldResult & { checked_at: string };
  id: string;
  entity_model: SheetContainsEntityModel;
  label: string;
  verdict: SheetContainsVerdict;
  expected_tabs: string[];
  missing_expected_tabs: string[];
  found: SheetContainsLocation[];
  reason?: "missing_call_qualification" | "created_on_unmatched" | "missing_from_mongo" | "no_sync";
  sheet_sync_hint: Array<{
    target: string;
    tab_name: string;
    row_number?: number;
    status: string;
  }>;
  open_job?: {
    job_id: string;
    status: string;
    resource: string;
  };
};

export type SheetContainsResult = {
  entity_model: SheetContainsEntityModel;
  checked_at: string;
  items: SheetContainsItem[];
};

/** Receipt stage from `GET sheet-sync/record-status`: created → in process → written. */
export type RecordSheetStage = "created" | "in_process" | "written" | "failed" | "not_tracked";

export type RecordSheetTarget = {
  /** `booking` rows belong to the cancelled booking (the cancellation chain rewrites Booked Deals). */
  record: "self" | "booking";
  target: string | null;
  tab_name: string | null;
  status: string | null;
  row_number: number | null;
  last_synced_at: string | null;
};

export type RecordSheetStatus = {
  entity_model: SheetContainsEntityModel;
  entity_id: string;
  mode: "queued" | "legacy" | "disabled";
  stage: RecordSheetStage;
  job: {
    id: string;
    status: string;
    resource: string;
    attempts: number;
    created_at: string | null;
    updated_at: string | null;
    last_error_at: string | null;
  } | null;
  targets: RecordSheetTarget[];
};

/** One saved record's sheet write receipt (signed Owner or Admin). Read-only. */
export async function fetchRecordSheetStatus(entityModel: SheetContainsEntityModel, entityId: string): Promise<RecordSheetStatus> {
  return requestJson<RecordSheetStatus>(
    proxyUrl("api/v1/admin/sheet-sync/record-status", { entity_model: entityModel, entity_id: entityId }),
  );
}

export type SheetJobRecordRow = {
  target: string | null;
  tab_name: string | null;
  status: string | null;
  row_number: number | null;
  last_synced_at: string | null;
};

/** One record a sheet job writes: the saved record, and for a chain its booking and lead. */
export type SheetJobRecord = {
  record: "lead" | "booking" | "cancellation";
  entity_model: SheetContainsEntityModel;
  entity_id: string;
  found: boolean;
  /** A delete job: the record's rows are being removed. */
  removal: boolean;
  expected_tabs: string[];
  skip_reason: string | null;
  rows: SheetJobRecordRow[];
};

export type SheetJobStatus = {
  id: string;
  status: string;
  stage: RecordSheetStage;
  resource: string;
  entity_model: SheetContainsEntityModel;
  entity_id: string;
  attempts: number;
  created_at: string | null;
  updated_at: string | null;
  last_error_at: string | null;
  records: SheetJobRecord[];
};

export type SheetJobStatusRead = {
  mode: RecordSheetStatus["mode"];
  jobs: SheetJobStatus[];
  /** Ids no longer in the outbox (retired after syncing). Normal, not an error. */
  missing: string[];
};

/** The jobs a save answered with, read by id (signed Owner or Admin). Read-only. */
export type SheetQueueView = "stuck" | "awaiting" | "failed" | "synced";

/** One job on the read-only Sheet queue (server-sanitized: no error text, lease or tombstone data). */
export type SheetQueueJob = {
  id: string;
  status: string;
  stage: RecordSheetStage;
  resource: string;
  removal: boolean;
  operation: string | null;
  entity_model: SheetContainsEntityModel;
  entity_id: string;
  attempts: number;
  due_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  last_error_at: string | null;
};

export type SheetQueueRead = {
  mode: RecordSheetStatus["mode"];
  view: SheetQueueView;
  counts: Record<Exclude<SheetQueueView,"stuck">, number> & {stuck?:number};
  approximate_counts?: SheetQueueView[];
  page: number;
  has_next_page: boolean;
  items: SheetQueueJob[];
};

/** `GET /api/v1/admin/sheet-sync/queue`: the Sheet queue tab (Owner or Admin; read only). */
export async function fetchSheetQueue(view: SheetQueueView, page: number): Promise<SheetQueueRead> {
  return requestJson<SheetQueueRead>(proxyUrl("api/v1/admin/sheet-sync/queue", { view, page: String(page), limit: "25" }));
}

export async function fetchSheetJobStatuses(ids: readonly string[]): Promise<SheetJobStatusRead> {
  return requestJson<SheetJobStatusRead>(proxyUrl("api/v1/admin/sheet-sync/job-status", { ids: ids.join(",") }));
}

export async function checkSheetContains(body: {
  entity_model: SheetContainsEntityModel;
  ids: string[];
}): Promise<SheetContainsResult> {
  return requestJson<SheetContainsResult>(proxyUrl("api/v1/admin/sheet-sync/contains"), {
    method: "POST",
    body: JSON.stringify(body),
  });
}
