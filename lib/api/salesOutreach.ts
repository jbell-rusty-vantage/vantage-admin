import { z } from "zod";

/**
 * Sales Outreach Desk (sod-v1) DTOs, mirrored from the server's Zod contracts (vantage-main-server
 * `src/validation/v1/salesOutreachReads.ts`, `salesOutreachCommands.ts`, `salesOutreachEnrollment.ts`,
 * `salesOutreach.ts` and `src/config/domain/salesOutreach.ts`). The server is the authority: field names,
 * enums and nullability follow it exactly. An additive server field or enum value never breaks a read:
 * - read objects are plain `z.object`, which drops a field the mirror does not know yet (harmless for a read);
 * - the read enums the server may grow are tolerant (`tolerantEnum` / `openEnum` below, listed in
 *   `SALES_OUTREACH_TOLERATED_ENUMS`): an unknown value reads as a safe fallback or is kept as text;
 * - the configuration value is loose at every level and keeps every enum as text, because the Owner's Settings
 *   PATCH sends the whole value back: a key or value the mirror does not know must survive the round trip.
 * `tests/outreach-desk/fixtures/server/` holds the server's own example payloads and `salesOutreach.test.ts`
 * parses every one of them (the drift guard: no field dropped, no unknown enum value reported).
 *
 * Honesty rules the admin renders (server handoff): a `null` count is pending, never 0; the cadence
 * unknown reasons (`cadence_disabled`, `cadence_shadow`, `policy_unavailable`, `coverage_incomplete`) mean
 * unavailable; a channel whose `verification.state` is `unverified` never reads overdue; overdue and ordering are
 * never computed in the browser.
 */

// ---------------------------------------------------------------------------------------------
// Vocabularies (src/config/domain/salesOutreach.ts)
// ---------------------------------------------------------------------------------------------

export const SALES_OUTREACH_CONTRACT_VERSION = "sod-v1" as const;
export const SALES_OUTREACH_TIMEZONE = "America/New_York" as const;
/** Server path (signed by the BFF) and the browser proxy path in front of it. */
export const SALES_OUTREACH_SERVER_PATH = "api/v1/admin/sales-outreach" as const;
export const SALES_OUTREACH_BFF_PATH = `/api/proxy/${SALES_OUTREACH_SERVER_PATH}` as const;

export const SALES_OUTREACH_LEAD_MODELS = ["FormLead", "CallLead"] as const;
export const SALES_OUTREACH_SUBJECT_STATUSES = ["active", "closed", "review"] as const;
export const SALES_OUTREACH_ENROLLMENT_KINDS = ["pilot", "intake", "expansion"] as const;
export const SALES_OUTREACH_RECEIVED_QUALITIES = ["instant", "wall_clock", "missing", "unreliable"] as const;
export const SALES_OUTREACH_PRIORITY_BASES = ["accepted_observation", "intake_default", "none"] as const;
export const SALES_OUTREACH_WORKFLOWS = ["new", "quoted", "daily", "discretion", "none", "closed"] as const;
export type SalesOutreachWorkflow = (typeof SALES_OUTREACH_WORKFLOWS)[number];
export const SALES_OUTREACH_PERIOD_START_KINDS = ["intake", "transition", "activation"] as const;
export const SALES_OUTREACH_FOLLOWUP_KINDS = ["quoted_date", "callback"] as const;
export const SALES_OUTREACH_FOLLOWUP_STATUSES = ["active", "fulfilled", "missed", "cancelled", "replaced", "blocked_reschedule"] as const;
export const SALES_OUTREACH_CHANNEL_STATUSES = ["not_required", "scheduled", "due", "overdue", "blocked", "pending", "completed"] as const;
export type SalesOutreachChannelStatus = (typeof SALES_OUTREACH_CHANNEL_STATUSES)[number];
export const SALES_OUTREACH_GOAL_STATES = ["goal", "no_goal_today", "not_on_roster"] as const;
export type SalesOutreachGoalState = (typeof SALES_OUTREACH_GOAL_STATES)[number];
export const SALES_OUTREACH_GOAL_COUNT_SCOPES = ["all_outbound", "eligible_new_quoted"] as const;
export type SalesOutreachGoalCountScope = (typeof SALES_OUTREACH_GOAL_COUNT_SCOPES)[number];
/**
 * P08a-1 `goals.roster_rule` (server `SALES_OUTREACH_ROSTER_RULES`): `explicit` = the configured
 * `rep_work_schedules` list is the roster (absent key); `desk_reps` = the roster is derived from the active
 * Agents with a current reviewed `sales_rep` link, and the list only holds per-rep settings.
 */
export const SALES_OUTREACH_ROSTER_RULES = ["explicit", "desk_reps"] as const;
export type SalesOutreachRosterRule = (typeof SALES_OUTREACH_ROSTER_RULES)[number];
/** olr C2c `cadence.no_contact_number_rule` values (server `SALES_OUTREACH_NO_CONTACT_NUMBER_RULES`). */
export const SALES_OUTREACH_NO_CONTACT_NUMBER_RULES = ["review_no_cadence"] as const;
/** olr C2d `evidence.call_association_rule` values (server `SALES_OUTREACH_CALL_ASSOCIATION_RULES`). */
export const SALES_OUTREACH_CALL_ASSOCIATION_RULES = ["number_lead", "single_active_subject_on_link"] as const;
/** `cadence.intake_default_rule` sources and values (server `intakeDefaultRuleSchema`). */
export const SALES_OUTREACH_INTAKE_SOURCES = ["website_form", "best_relocation", "ringcentral_call", "manual", "granot_created"] as const;
export type SalesOutreachIntakeSource = (typeof SALES_OUTREACH_INTAKE_SOURCES)[number];
export const SALES_OUTREACH_INTAKE_DEFAULTS = ["new", "review"] as const;
export const SALES_OUTREACH_ROLES = ["owner", "manager", "rep"] as const;
export type SalesOutreachRole = (typeof SALES_OUTREACH_ROLES)[number];
export const SALES_OUTREACH_ERROR_CODES = [
  "FORBIDDEN",
  "REP_NOT_LINKED",
  "INVALID_INPUT",
  "IDEMPOTENCY_KEY_REQUIRED",
  "NOT_FOUND",
  "REVISION_CONFLICT",
  "IDEMPOTENCY_CONFLICT",
  "CURSOR_EXPIRED",
  "CONFIGURATION_UNAVAILABLE",
  "PROJECTION_PENDING",
  "SERVICE_UNAVAILABLE",
  "INTERNAL",
] as const;
export type SalesOutreachErrorCode = (typeof SALES_OUTREACH_ERROR_CODES)[number];
export const SALES_OUTREACH_CADENCE_EXPOSURES = ["shadow", "enforcement"] as const;
export type SalesOutreachCadenceExposure = (typeof SALES_OUTREACH_CADENCE_EXPOSURES)[number];
export const SALES_OUTREACH_QUEUE_STATES = ["needs_contact", "all_active", "blocked", "pending"] as const;
export type SalesOutreachQueueState = (typeof SALES_OUTREACH_QUEUE_STATES)[number];
export const SALES_OUTREACH_QUEUE_SORTS = ["urgency", "lead_received", "last_interaction", "move_date"] as const;
export type SalesOutreachQueueSort = (typeof SALES_OUTREACH_QUEUE_SORTS)[number];
/** Every `GET /queue` query key the server accepts (its query schema is strict: anything else is 400). */
export const SALES_OUTREACH_QUEUE_FILTERS = [
  "queue_scope",
  "search",
  "priority",
  "workflow",
  "move_date_from",
  "move_date_to",
  "move_date_unknown",
  "agent_id",
  "unassigned",
  "state",
  "sort",
  "direction",
  "cursor",
  "limit",
] as const;
export type SalesOutreachQueueFilterKey = (typeof SALES_OUTREACH_QUEUE_FILTERS)[number];
export const SALES_OUTREACH_LIVE_TOPICS = ["outreach_desk", "outreach_goal", "outreach_configuration", "outreach_rep_metrics", "outreach_pool"] as const;
export type SalesOutreachLiveTopic = (typeof SALES_OUTREACH_LIVE_TOPICS)[number];
export const SALES_OUTREACH_LIVE_VERSION = 1 as const;

export const SALES_OUTREACH_COVERAGE_STATES = ["complete", "partial", "unknown"] as const;
/** `off_hours`: SMS only, outside the server's SMS poll window [07:45, 20:30) New York while capture was current at its close. */
export const SALES_OUTREACH_CAPTURE_FRESHNESS_STATES = ["fresh", "delayed", "off_hours", "not_connected", "unknown"] as const;
export const SALES_OUTREACH_GRANOT_FRESHNESS_STATES = ["observed", "unknown"] as const;
export const SALES_OUTREACH_CONFIGURATION_STATES = ["uninitialized", "active", "unavailable"] as const;
/**
 * Cadence metric reasons (overdue, quoted with gaps, unassigned overdue, the attention list). `coverage_incomplete`
 * (lifecycle repair A2, listed admin-first) means RingCentral capture coverage can't prove which deadlines have
 * passed, so the count is unknown, never 0.
 */
export const SALES_OUTREACH_CADENCE_UNKNOWN_REASONS = ["cadence_disabled", "cadence_shadow", "policy_unavailable", "coverage_incomplete"] as const;
export type SalesOutreachCadenceUnknownReason = (typeof SALES_OUTREACH_CADENCE_UNKNOWN_REASONS)[number];
/** Due-count reasons (rep-days `calls_due_today` / `sms_due_today`): the same values (`coverage_incomplete` when a due requirement's remaining is unknown). */
export const SALES_OUTREACH_DUE_TODAY_UNKNOWN_REASONS = [...SALES_OUTREACH_CADENCE_UNKNOWN_REASONS] as const;
export type SalesOutreachDueTodayUnknownReason = (typeof SALES_OUTREACH_DUE_TODAY_UNKNOWN_REASONS)[number];
/**
 * A channel's read-time verification (lifecycle repair A2): `unverified` = a deadline has passed but capture coverage
 * can't prove it yet, so the channel reads "Due — not yet verified", never overdue.
 */
export const SALES_OUTREACH_VERIFICATION_STATES = ["verified", "unverified"] as const;
export type SalesOutreachVerificationState = (typeof SALES_OUTREACH_VERIFICATION_STATES)[number];
export const SALES_OUTREACH_MOVE_DATE_REVIEWS = ["passed", "unknown"] as const;
export const SALES_OUTREACH_VIEWS = ["team", "my", "activity", "settings", "numbers", "accounts"] as const;
export type SalesOutreachView = (typeof SALES_OUTREACH_VIEWS)[number];
export const SALES_OUTREACH_DESK_UNAVAILABLE_REASONS = ["configuration_uninitialized", "configuration_unavailable", "desk_disabled"] as const;
export const SALES_OUTREACH_DEPLOYED_READS = ["capabilities", "rep_days", "rep_metrics", "team", "queue", "outreach_detail", "live"] as const;
export const SALES_OUTREACH_GOAL_BASES = ["work_schedule", "default_goal", "override", "not_scheduled", "not_on_roster"] as const;
export const SALES_OUTREACH_ACTUAL_BASES = ["projection", "no_activity_recorded", "pending"] as const;
export const SALES_OUTREACH_QUEUE_WORKFLOWS = ["new", "quoted", "daily", "discretion", "none", "other"] as const;
export const SALES_OUTREACH_MOVE_DATE_UNKNOWN_MODES = ["include", "exclude", "only"] as const;
export const SALES_OUTREACH_QUEUE_DEFAULT_LIMIT = 25;
export const SALES_OUTREACH_QUEUE_MAX_LIMIT = 100;
export const SALES_OUTREACH_PROJECTION_STATES = ["current", "stale_policy", "pending", "cadence_disabled", "policy_unavailable"] as const;
export const SALES_OUTREACH_RESTRICTION_STATES = ["active", "resolved", "expired", "all"] as const;
export const SALES_OUTREACH_ENROLLMENT_PARTITIONS = ["in_scope", "older", "already_enrolled", "closed", "excluded", "review", "not_new_or_quoted"] as const;
export type SalesOutreachEnrollmentPartition = (typeof SALES_OUTREACH_ENROLLMENT_PARTITIONS)[number];

/** Labels the admin shows for each count scope (FAST-TRACK "M1 goal scope"); server `SALES_OUTREACH_COUNT_SCOPE_LABELS`. */
export const SALES_OUTREACH_COUNT_SCOPE_LABELS = {
  all_outbound: "Outbound calls",
  eligible_new_quoted: "Outbound calls (New/Quoted leads)",
} as const satisfies Record<SalesOutreachGoalCountScope, string>;
export const SALES_OUTREACH_OTHER_OUTBOUND_LABEL = "Other outbound" as const;
/**
 * Why one call is (or is not) credited to an enrolled New/Quoted Lead (server contact events' `association_reason`,
 * lifecycle repair C8). Stored server-side only; the admin sees them as the keys of an "Other outbound" breakdown.
 */
export const SALES_OUTREACH_ASSOCIATION_REASONS = ["eligible", "not_new_quoted", "ambiguous", "no_lead", "lead_not_enrolled", "before_activation", "lead_closed"] as const;
/**
 * The buckets of a rep-day's `other_outbound.breakdown` (server `SALES_OUTREACH_OTHER_OUTBOUND_BUCKETS`): every
 * association reason except `eligible`, plus `unknown` for calls derived before the reason was stored.
 */
export const SALES_OUTREACH_OTHER_OUTBOUND_BUCKETS = ["no_lead", "lead_not_enrolled", "lead_closed", "before_activation", "ambiguous", "not_new_quoted", "unknown"] as const;
export type SalesOutreachOtherOutboundBucket = (typeof SALES_OUTREACH_OTHER_OUTBOUND_BUCKETS)[number];
export const SALES_OUTREACH_GOAL_STATE_LABELS = {
  goal: null,
  no_goal_today: "No goal today",
  not_on_roster: "Not on roster",
} as const satisfies Record<SalesOutreachGoalState, string | null>;

// ---------------------------------------------------------------------------------------------
// Tolerant enums (an enum value the server adds later never fails a read)
// ---------------------------------------------------------------------------------------------

/**
 * How an unknown value is read: `fallback` maps it to a fixed safe value of the enum (neutral, never red, never
 * "done"); `text` keeps the server's string (reasons the copy already falls back on, and every configuration enum,
 * which the Settings PATCH must send back unchanged); `dropped` removes it from a list (capabilities).
 */
export type SalesOutreachToleranceMode = "fallback" | "text" | "dropped";
export type SalesOutreachUnknownValue = { field: string; value: unknown; mode: SalesOutreachToleranceMode; fallback: string | null };
export type SalesOutreachToleratedEnum = {
  field: string;
  values: readonly string[];
  mode: SalesOutreachToleranceMode;
  fallback: string | null;
  /** The schema for one value (a list for `dropped`), for tests. */
  schema: z.ZodType;
};

/** Every tolerated enum the mirror reads (the handoff lists these so the server may emit new values after this deploys). */
export const SALES_OUTREACH_TOLERATED_ENUMS: SalesOutreachToleratedEnum[] = [];

type UnknownValueListener = (event: SalesOutreachUnknownValue) => void;
let unknownValueListener: UnknownValueListener | null = null;
const warnedUnknownValues = new Set<string>();

/** Observes unknown enum values (tests; the drift guard asserts the server examples report none). Returns an unsubscribe. */
export function onSalesOutreachUnknownValue(listener: UnknownValueListener): () => void {
  const previous = unknownValueListener;
  unknownValueListener = listener;
  return () => {
    unknownValueListener = previous;
  };
}

function reportUnknownValue(event: SalesOutreachUnknownValue): void {
  if (unknownValueListener) {
    unknownValueListener(event);
    return;
  }
  if (process.env.NODE_ENV !== "development") return;
  const key = `${event.field}\u0000${String(event.value)}`;
  if (warnedUnknownValues.has(key)) return;
  warnedUnknownValues.add(key);
  const outcome = event.mode === "fallback" ? `read as "${event.fallback}"` : event.mode === "dropped" ? "dropped" : "kept as text";
  console.warn(`[outreach-desk] unknown ${event.field} value ${JSON.stringify(event.value)} from the server; ${outcome}. Update lib/api/salesOutreach.ts.`);
}

type EnumValues = readonly [string, ...string[]];

function register<S extends z.ZodType>(field: string, values: EnumValues, mode: SalesOutreachToleranceMode, fallback: string | null, schema: S): S {
  SALES_OUTREACH_TOLERATED_ENUMS.push({ field, values, mode, fallback, schema });
  return schema;
}

/** A read enum whose unknown string value reads as `fallback` (a missing or non-string value still fails). */
function tolerantEnum<const T extends EnumValues>(field: string, values: T, fallback: T[number]) {
  const known = new Set<string>(values);
  const schema = z.preprocess((value) => {
    if (typeof value !== "string" || known.has(value)) return value;
    reportUnknownValue({ field, value, mode: "fallback", fallback });
    return fallback;
  }, z.enum(values));
  return register(field, values, "fallback", fallback, schema);
}

/** An enum kept as text: any string parses unchanged (typed with the known values for completion); unknown values are reported. */
function openEnum<const T extends EnumValues>(field: string, values: T) {
  const known = new Set<string>(values);
  const schema = z.custom<T[number] | (string & {})>((value) => {
    if (typeof value !== "string") return false;
    if (!known.has(value)) reportUnknownValue({ field, value, mode: "text", fallback: null });
    return true;
  }, `expected a string (${field})`);
  return register(field, values, "text", null, schema);
}

/** A list of enum values whose unknown members are dropped (the rest keep their order). */
function tolerantEnumList<const T extends EnumValues>(field: string, values: T) {
  const known = new Set<string>(values);
  const schema = z.preprocess((value) => {
    if (!Array.isArray(value)) return value;
    return value.filter((item) => {
      if (typeof item !== "string" || known.has(item)) return true;
      reportUnknownValue({ field, value: item, mode: "dropped", fallback: null });
      return false;
    });
  }, z.array(z.enum(values)));
  return register(field, values, "dropped", null, schema);
}

/** A fixed server label; a different string reads as the known label. */
function tolerantLiteral<const T extends string>(field: string, value: T) {
  const schema = z.preprocess((input) => {
    if (typeof input !== "string" || input === value) return input;
    reportUnknownValue({ field, value: input, mode: "fallback", fallback: value });
    return value;
  }, z.literal(value));
  return register(field, [value], "fallback", value, schema);
}

// Read enums the repair may grow (research/LANE-D-admin-consumers.md §2–§6) and the parts of every read.
const channelStatusSchema = tolerantEnum("channel.status (queue rows, team attention rows, detail requirements, shadow labels)", SALES_OUTREACH_CHANNEL_STATUSES, "pending");
/** An unknown verification state reads `unverified`: the safe side (amber "not yet verified", never red overdue). */
const verificationStateSchema = tolerantEnum("channel verification.state (queue rows, team attention rows, detail requirements)", SALES_OUTREACH_VERIFICATION_STATES, "unverified");
const coverageStateSchema = tolerantEnum("coverage.state (channel and rep-day coverage)", SALES_OUTREACH_COVERAGE_STATES, "unknown");
const captureFreshnessStateSchema = tolerantEnum("freshness.calls/sms.state (every read)", SALES_OUTREACH_CAPTURE_FRESHNESS_STATES, "unknown");
const granotFreshnessStateSchema = tolerantEnum("freshness.granot.state (every read)", SALES_OUTREACH_GRANOT_FRESHNESS_STATES, "unknown");
const configurationStateSchema = tolerantEnum("configuration_state (every read, team readiness, GET /configuration)", SALES_OUTREACH_CONFIGURATION_STATES, "unavailable");
const cadenceUnknownReasonSchema = openEnum("cadence metric unknown_reason (overdue/quoted metrics, leads_needing_attention)", SALES_OUTREACH_CADENCE_UNKNOWN_REASONS);
const dueTodayUnknownReasonSchema = openEnum("due-today metric unknown_reason (calls_due_today, sms_due_today)", SALES_OUTREACH_DUE_TODAY_UNKNOWN_REASONS);
const goalsUnknownReasonSchema = openEnum("rep-days unknown_reason / team goals_unknown_reason", ["goal_metrics_disabled"]);
const workflowSchema = tolerantEnum("workflow (queue rows, detail policy/period/window history, enrollment candidates)", SALES_OUTREACH_WORKFLOWS, "none");
const queueSubjectStatusSchema = tolerantEnum("queue row subject_status", ["active", "review"], "review");
const subjectStatusSchema = tolerantEnum("detail subject.status", SALES_OUTREACH_SUBJECT_STATUSES, "review");
const receivedQualitySchema = tolerantEnum("detail subject.received_quality", SALES_OUTREACH_RECEIVED_QUALITIES, "unreliable");
const enrollmentKindSchema = tolerantEnum("enrollment kind (detail subject.enrollment.kind)", SALES_OUTREACH_ENROLLMENT_KINDS, "expansion");
const priorityBasisSchema = tolerantEnum("detail priority.basis", SALES_OUTREACH_PRIORITY_BASES, "none");
const projectionStateSchema = tolerantEnum("detail policy.projection_state", SALES_OUTREACH_PROJECTION_STATES, "pending");
const periodStartKindSchema = tolerantEnum("detail policy.period.start_kind", SALES_OUTREACH_PERIOD_START_KINDS, "activation");
const countScopeSchema = tolerantEnum("rep-day count_scope", SALES_OUTREACH_GOAL_COUNT_SCOPES, "all_outbound");
const countScopeOrMixedSchema = tolerantEnum("count_scope (rep-days and team goals)", [...SALES_OUTREACH_GOAL_COUNT_SCOPES, "mixed"], "mixed");
/** The secondary count's scope is kept as text: an unknown scope reads with neutral copy, never as another scope's words. */
const alternateCountScopeSchema = openEnum("alternate count_scope (rep-day alternate_scope, team outbound_calls.alternate)", SALES_OUTREACH_GOAL_COUNT_SCOPES);
const actualBasisSchema = tolerantEnum("rep-day actual_basis", SALES_OUTREACH_ACTUAL_BASES, "pending");
const goalStateSchema = tolerantEnum("rep-day goal_state", SALES_OUTREACH_GOAL_STATES, "no_goal_today");
const goalBasisSchema = tolerantEnum("rep-day goal_provenance.basis", SALES_OUTREACH_GOAL_BASES, "not_scheduled");
const goalSourceSchema = tolerantEnum("rep-day goal_provenance.source", ["configuration", "projection_snapshot"], "projection_snapshot");
const otherOutboundLabelSchema = tolerantLiteral("rep-day other_outbound.label", SALES_OUTREACH_OTHER_OUTBOUND_LABEL);
const queueStateEchoSchema = tolerantEnum("queue filters.state (echo)", SALES_OUTREACH_QUEUE_STATES, "needs_contact");
const enrollmentPartitionSchema = tolerantEnum("enrollment partition (candidates list and rows)", SALES_OUTREACH_ENROLLMENT_PARTITIONS, "review");
const enrollmentScopeModeSchema = tolerantEnum("enrollment scope.mode", ["backfill_scope", "selected"], "backfill_scope");
const enrollmentRunKindSchema = tolerantEnum("enrollment report kind", ["pilot", "expansion"], "expansion");
const enrollmentApplyStatusSchema = tolerantEnum("enrollment apply status", ["running", "completed", "paused", "lease_held", "failed"], "running");
const enrollmentVerifyStatusSchema = tolerantEnum("enrollment verify run_status", ["running", "completed", "failed", "paused"], "running");
const deskUnavailableReasonSchema = tolerantEnum("capabilities unavailable_reason", SALES_OUTREACH_DESK_UNAVAILABLE_REASONS, "configuration_unavailable");

// ---------------------------------------------------------------------------------------------
// Shared atoms
// ---------------------------------------------------------------------------------------------

export const salesOutreachBusinessDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const [y, m, d] = value.split("-").map(Number) as [number, number, number];
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  }, "invalid calendar date");
export const salesOutreachObjectIdSchema = z.string().regex(/^[a-f\d]{24}$/);
export const salesOutreachAgentIdSchema = salesOutreachObjectIdSchema;
export const salesOutreachSubjectIdSchema = salesOutreachObjectIdSchema;
/** Read instants: the server writes `Z`; an explicit offset is accepted too. */
const instant = z.iso.datetime({ offset: true });
const nullableInstant = instant.nullable();
const count = z.number().int().min(0);

export const salesOutreachCoverageSchema = z.object({
  state: coverageStateSchema,
  known_complete_through: nullableInstant,
  required_through: instant,
  gaps: z.array(z.object({ from: nullableInstant, to: instant })).max(50),
});

export const salesOutreachCaptureFreshnessSchema = z.object({
  state: captureFreshnessStateSchema,
  last_updated_at: nullableInstant,
  known_complete_through: nullableInstant,
  age_seconds: count.nullable(),
  /** Why the source is not fresh (server free text, shown through `deskCopy.freshness.reasons`); null when fresh. */
  reason: z.string().nullable(),
  /**
   * Lifecycle repair A3-fresh (calls only; always null for SMS): the last Call Log confirmation and the newest call
   * webhook receipt. Optional because servers before A3-fresh omit them.
   */
  last_confirmation_at: nullableInstant.optional(),
  last_webhook_at: nullableInstant.optional(),
});

/**
 * Lifecycle repair C7 (`freshness.sms.pending`): SMS still `pending_identity` (the sending rep is not confirmed) or
 * `pending_association` (not matched to one lead) over the last `window_days` (7) by event time, summed over the
 * current rep mailboxes; `mailboxes` lists those with any (≤ 100, by extension; `agent_id` null when the mailbox is no
 * longer a reviewed rep's). Null while rep SMS capture is off and before the first count.
 */
export const salesOutreachSmsPendingSchema = z.object({
  identity: count,
  association: count,
  window_days: z.number().int().min(1),
  mailboxes: z.array(
    z.object({
      extension_id: z.string(),
      agent_id: salesOutreachAgentIdSchema.nullable(),
      identity: count,
      association: count,
    }),
  ),
});
export type SalesOutreachSmsPending = z.infer<typeof salesOutreachSmsPendingSchema>;

export const salesOutreachFreshnessSchema = z.object({
  calls: salesOutreachCaptureFreshnessSchema,
  /** SMS adds `pending` (C7); optional because servers before C7 omit it. The calls block has no such field. */
  sms: salesOutreachCaptureFreshnessSchema.extend({ pending: salesOutreachSmsPendingSchema.nullable().optional() }),
  granot: z.object({
    state: granotFreshnessStateSchema,
    last_observed_at: nullableInstant,
    age_seconds: count.nullable(),
  }),
});
export type SalesOutreachFreshness = z.infer<typeof salesOutreachFreshnessSchema>;
export type SalesOutreachCaptureFreshness = z.infer<typeof salesOutreachCaptureFreshnessSchema>;

const scopeSchema = z.object({
  role: z.enum(SALES_OUTREACH_ROLES),
  agent_id: salesOutreachAgentIdSchema.nullable(),
});

const baseReadSchema = z.object({
  contract_version: z.literal(SALES_OUTREACH_CONTRACT_VERSION),
  as_of: instant,
  timezone: z.literal(SALES_OUTREACH_TIMEZONE),
  scope: scopeSchema,
  configuration_state: configurationStateSchema,
  configuration_version: z.string().nullable(),
  configuration_revision: count.nullable(),
});

const commonReadSchema = baseReadSchema.extend({
  projection_revision: count.nullable(),
  freshness: salesOutreachFreshnessSchema,
});

/** A cadence metric: `value` null with an `unknown_reason` means unavailable, never 0. */
export const salesOutreachCadenceMetricSchema = z.object({
  value: count.nullable(),
  unknown_reason: cadenceUnknownReasonSchema.nullable(),
});
export type SalesOutreachCadenceMetric = z.infer<typeof salesOutreachCadenceMetricSchema>;

/** A due count (call attempts or SMS sends); `coverage_incomplete` when a due requirement's remaining is unknown. */
export const salesOutreachDueTodayMetricSchema = z.object({
  value: count.nullable(),
  unknown_reason: dueTodayUnknownReasonSchema.nullable(),
});
export type SalesOutreachDueTodayMetric = z.infer<typeof salesOutreachDueTodayMetricSchema>;

/**
 * Read-time verification of a passed deadline (lifecycle repair A2). `verified`: coverage proves the deadline, so the
 * status may be `overdue`. `unverified`: the deadline passed at `unverified_since` but capture coverage
 * (`verified_through`, null = no capture coverage yet) is behind it; the status stays `due`.
 */
export const salesOutreachChannelVerificationSchema = z.object({
  state: verificationStateSchema,
  verified_through: nullableInstant,
  unverified_since: nullableInstant,
});
export type SalesOutreachChannelVerification = z.infer<typeof salesOutreachChannelVerificationSchema>;

/**
 * One channel's requirement; `status` is already derived at `as_of` by the server. From A2 a passed deadline reads
 * `overdue` only when coverage proves it, otherwise `due` with `verification.state = unverified`. `verification` is
 * absent from servers before A2 and null when no deadline has passed (and in shadow).
 */
export const salesOutreachChannelSchema = z.object({
  required: count.nullable(),
  verified_completed: count.nullable(),
  remaining: count.nullable(),
  due_at: nullableInstant,
  oldest_actionable_due_at: nullableInstant,
  status: channelStatusSchema,
  completion_kind: z.string().nullable(),
  coverage: z.object({
    state: coverageStateSchema,
    known_complete_through: nullableInstant,
    gaps: z.array(z.unknown()).max(50),
  }),
  blocked_reason: z.string().nullable(),
  verification: salesOutreachChannelVerificationSchema.nullable().optional(),
});
export type SalesOutreachChannelDto =z.infer<typeof salesOutreachChannelSchema>;

export const salesOutreachStatusFlagsSchema = z.object({
  needs_contact: z.boolean(),
  overdue: z.boolean(),
  blocked: z.boolean(),
  pending: z.boolean(),
  move_date_passed: z.boolean(),
  move_date_unknown: z.boolean(),
  job_pending: z.boolean(),
  advisory_cooldown: z.boolean(),
});
export type SalesOutreachStatusFlags = z.infer<typeof salesOutreachStatusFlagsSchema>;

/** Shared Pool state is server evaluated; no browser action can complete this duty. */
export const salesOutreachPoolSchema = z.object({
  business_date: salesOutreachBusinessDateSchema,
  state: z.enum(["due", "completed", "coverage_pending", "blocked", "waived", "scheduled"]),
  due_at: nullableInstant,
  completed_at: nullableInstant,
  completed_by_agent_id: salesOutreachAgentIdSchema.nullable(),
  completed_by_agent_name: z.string().nullable(),
  completion_event_id: salesOutreachObjectIdSchema.nullable(),
}).strict();
export type SalesOutreachPoolDto = z.infer<typeof salesOutreachPoolSchema>;

export const salesOutreachPoolSummarySchema = z.object({
  team_due: count,
  team_completed: count,
  assigned_due: count,
  assigned_completed: count,
  actual_outbound: count,
}).strict();
export type SalesOutreachPoolSummaryDto = z.infer<typeof salesOutreachPoolSummarySchema>;

export const salesOutreachQueueRowSchema = z.object({
  pool: salesOutreachPoolSchema.nullable().optional(),
  subject_id: salesOutreachSubjectIdSchema,
  job_no: z.string().nullable(),
  /** "Job number pending": Copy job # is disabled, the row is never hidden and no number is fabricated. */
  job_pending: z.boolean(),
  phone: z.string().nullable(),
  name: z.string().nullable(),
  move_date: salesOutreachBusinessDateSchema.nullable(),
  move_date_review: z.enum(SALES_OUTREACH_MOVE_DATE_REVIEWS).nullable(),
  priority_raw: z.string().nullable(),
  workflow: workflowSchema.nullable(),
  subject_status: queueSubjectStatusSchema,
  assigned_agent_id: salesOutreachAgentIdSchema.nullable(),
  assigned_agent_name: z.string().nullable(),
  received_at: nullableInstant,
  last_interaction_at: nullableInstant,
  oldest_actionable_due_at: nullableInstant,
  next_action_due_at: nullableInstant,
  call: salesOutreachChannelSchema,
  sms: salesOutreachChannelSchema,
  status_flags: salesOutreachStatusFlagsSchema,
  exposure: z.enum(SALES_OUTREACH_CADENCE_EXPOSURES),
  computed_as_of: instant,
  publication_revision: count,
  /** New schedule day (received date = Day 1) stored by the evaluator; null outside the `new` workflow or when none was stored. */
  schedule_day: z.number().int().nullable(),
});
export type SalesOutreachQueueRowDto = z.infer<typeof salesOutreachQueueRowSchema>;

// ---------------------------------------------------------------------------------------------
// GET /capabilities
// ---------------------------------------------------------------------------------------------

/**
 * The read-only New lead schedule every desk role may see (a 1:1 copy of the configuration's `cadence.*`). A null
 * inner value is not configured; `quoted` is null today (the configuration holds no Quoted daily-call value).
 */
export const salesOutreachCadenceSummarySchema = z.object({
  policy_version: z.string().nullable(),
  new: z.object({
    days_1_3_calls: z.object({ required: count, optional: count }).nullable(),
    call_slots: z
      .array(z.object({ from_day: z.number().int().min(1), to_day: z.number().int().min(1).nullable(), calls_per_day: z.number().int().min(1) }))
      .nullable(),
    sms_sequence: z
      .object({
        initial_days: z.array(z.number().int().min(1)),
        repeat_from_day: z.number().int().min(1),
        repeat_every_days: z.number().int().min(1),
      })
      .nullable(),
  }),
  quoted: z.object({ daily_calls_when_due: count.nullable() }).nullable(),
});
export type SalesOutreachCadenceSummaryDto = z.infer<typeof salesOutreachCadenceSummarySchema>;

export const salesOutreachCapabilitiesSchema = baseReadSchema.extend({
  controls: z.object({
    desk_enabled: z.boolean(),
    goal_metrics_enabled: z.boolean(),
    rep_sms_capture_enabled: z.boolean(),
    cadence_shadow_enabled: z.boolean(),
    cadence_enforcement_enabled: z.boolean(),
    intake_admission_enabled: z.boolean(),
  }),
  desk_available: z.boolean(),
  unavailable_reason: deskUnavailableReasonSchema.nullable(),
  permitted_views: tolerantEnumList("capabilities permitted_views", SALES_OUTREACH_VIEWS),
  permitted_filters: z.object({
    rep_days: tolerantEnumList("capabilities permitted_filters.rep_days", ["business_day", "agent_id"]),
    team: tolerantEnumList("capabilities permitted_filters.team", ["business_day"]),
    queue: tolerantEnumList("capabilities permitted_filters.queue", SALES_OUTREACH_QUEUE_FILTERS),
  }),
  live_topics: tolerantEnumList("capabilities live_topics", SALES_OUTREACH_LIVE_TOPICS),
  permitted_commands: z.array(z.string()),
  role_capabilities: z.array(z.string()),
  deployed_reads: tolerantEnumList("capabilities deployed_reads", SALES_OUTREACH_DEPLOYED_READS),
  /** Served to every role whenever the configuration is active (also with the desk off); null otherwise. */
  cadence_summary: salesOutreachCadenceSummarySchema.nullable(),
});
export type SalesOutreachCapabilitiesDto = z.infer<typeof salesOutreachCapabilitiesSchema>;

// ---------------------------------------------------------------------------------------------
// GET /rep-days
// ---------------------------------------------------------------------------------------------

export const salesOutreachGoalProvenanceSchema = z.object({
  source: goalSourceSchema,
  basis: goalBasisSchema,
  configuration_version: z.string().nullable(),
  roster_version: z.string().nullable(),
  scheduled_working_day: z.boolean().nullable(),
  override: z
    .object({
      business_date: salesOutreachBusinessDateSchema,
      goal: count,
      reason: z.enum(["absence", "partial_day"]),
    })
    .nullable(),
});

/**
 * "Other outbound" by why the calls did not reach an enrolled New/Quoted Lead (lifecycle repair C8); sums to the
 * matching `other_outbound` count. The reasons are object keys, so a bucket this mirror does not list yet is kept
 * (`catchall`) and read with neutral copy instead of vanishing from a tooltip that must add up.
 */
export const salesOutreachOtherOutboundBreakdownSchema = z
  .object({
    no_lead: count,
    lead_not_enrolled: count,
    lead_closed: count,
    before_activation: count,
    ambiguous: count,
    not_new_quoted: count,
    unknown: count,
  } satisfies Record<SalesOutreachOtherOutboundBucket, typeof count>)
  .catchall(count);
export type SalesOutreachOtherOutboundBreakdown = z.infer<typeof salesOutreachOtherOutboundBreakdownSchema>;

/**
 * The same day counted under the other scope (lifecycle repair C1b): a secondary figure that never drives `remaining`,
 * `progress` or `goal_reached`. Same honesty rule as the headline: null is pending, never 0.
 */
export const salesOutreachAlternateScopeSchema = z.object({
  count_scope: alternateCountScopeSchema,
  count_scope_label: z.string(),
  actual_confirmed: count.nullable(),
  actual_awaiting_confirmation: count.nullable(),
});
export type SalesOutreachAlternateScope = z.infer<typeof salesOutreachAlternateScopeSchema>;

export const salesOutreachRepDaySchema = z.object({
  agent_id: salesOutreachAgentIdSchema,
  agent_name: z.string().nullable(),
  reviewed_link: z.boolean(),
  goal_state: goalStateSchema,
  goal_label: z.string().nullable(),
  goal: count.nullable(),
  goal_provenance: salesOutreachGoalProvenanceSchema,
  count_scope: countScopeSchema,
  count_scope_label: z.string(),
  /** Confirmed (Call Log) outbound credits; null while pending, never a guessed 0. */
  actual_confirmed: count.nullable(),
  /** Webhook-seen calls not yet in the Call Log: shown separately, never counted toward progress. */
  actual_awaiting_confirmation: count.nullable(),
  actual_basis: actualBasisSchema,
  remaining: count.nullable(),
  /** Capped at 1 by the server; null without a positive goal or a known actual. */
  progress: z.number().min(0).max(1).nullable(),
  goal_reached: z.boolean().nullable(),
  /**
   * Calls that did not reach an enrolled New/Quoted Lead (all outbound − eligible, in both scopes). `breakdown` (C8) is
   * null while `count` is null and for a row written before reasons were stored; optional so an older server parses.
   */
  other_outbound: z.object({
    count: count.nullable(),
    label: otherOutboundLabelSchema,
    breakdown: salesOutreachOtherOutboundBreakdownSchema.nullable().optional(),
  }),
  /** C1b secondary count; null for a row written before both counts were stored; optional for an older server. */
  alternate_scope: salesOutreachAlternateScopeSchema.nullable().optional(),
  coverage: salesOutreachCoverageSchema,
  unknown_reason: z.string().nullable(),
  projection_revision: count.nullable(),
  computed_as_of: nullableInstant,
  /*
   * Cadence counts for the rep's current assignment at `as_of`, whatever `business_day` is shown. Units differ
   * (Leads, call attempts, SMS sends): never compare one with another.
   */
  overdue_leads: salesOutreachCadenceMetricSchema,
  calls_due_today: salesOutreachDueTodayMetricSchema,
  sms_due_today: salesOutreachDueTodayMetricSchema,
});
export type SalesOutreachRepDayDto = z.infer<typeof salesOutreachRepDaySchema>;

const countScopeOrMixed = countScopeOrMixedSchema;

export const salesOutreachRepDaysSchema = commonReadSchema.extend({
  business_day: salesOutreachBusinessDateSchema,
  is_today: z.boolean(),
  goal_metrics_enabled: z.boolean(),
  count_scope: countScopeOrMixed.nullable(),
  reps: z.array(salesOutreachRepDaySchema).nullable(),
  unknown_reason: goalsUnknownReasonSchema.nullable(),
});
export type SalesOutreachRepDaysDto = z.infer<typeof salesOutreachRepDaysSchema>;

export type SalesOutreachRepDaysQuery = { business_day?: string; agent_id?: string };

// ---------------------------------------------------------------------------------------------
// GET /team
// ---------------------------------------------------------------------------------------------

export const salesOutreachTeamGoalsSchema = z.object({
  count_scope: countScopeOrMixed.nullable(),
  count_scope_label: z.string().nullable(),
  outbound_calls: z.object({
    actual: count.nullable(),
    goal: count,
    progress: z.number().min(0).max(1).nullable(),
    incomplete: z.boolean(),
    pending_agent_ids: z.array(salesOutreachAgentIdSchema),
    unknown_reason: z.string().nullable(),
    /**
     * C1b: roster reps' confirmed calls under the other scope. Null on a mixed-scope day; `actual` null when any roster
     * rep's alternate is unknown (never a partial sum). Optional for an older server.
     */
    alternate: z.object({ count_scope: alternateCountScopeSchema, actual: count.nullable() }).nullable().optional(),
  }),
  reps_at_goal: z.object({ count, of: count, pending: count }),
  other_outbound_total: count.nullable(),
  /** C8: roster reps' breakdowns summed; null when any roster rep's is null. Optional for an older server. */
  other_outbound_breakdown: salesOutreachOtherOutboundBreakdownSchema.nullable().optional(),
  roster_size: count,
  /**
   * P08a-1: the day's outbound calls by Agents who are not on the effective roster (not active, or not connected
   * in Accounts) — no rep row, no goal, told to the Owner as a footnote. Null under the explicit roster rule and
   * for a Manager; optional for an older server.
   */
  other_callers: z
    .object({ agents: count, agent_ids: z.array(salesOutreachAgentIdSchema), confirmed: count, awaiting_confirmation: count })
    .nullable()
    .optional(),
});

/** P08a-1: the effective roster behind `daily_call_goals` (`GET /team.roster`). */
export const salesOutreachRosterSchema = z.object({
  rule: openEnum("team roster.rule", SALES_OUTREACH_ROSTER_RULES),
  roster_version: z.string().nullable(),
  at: instant,
  members: z.array(
    z.object({
      agent_id: salesOutreachAgentIdSchema,
      agent_name: z.string().nullable(),
      working_days: z.array(z.number().int().min(1).max(7)),
      scheduled_goal: count.nullable(),
      schedule_source: openEnum("team roster.members[].schedule_source", ["configured", "default"]),
    }),
  ),
});
export type SalesOutreachRosterDto = z.infer<typeof salesOutreachRosterSchema>;

/** `GET /team` goal rows are the same composed rows as `GET /rep-days`. */
export const salesOutreachDailyCallGoalRowSchema = salesOutreachRepDaySchema;
export type SalesOutreachDailyCallGoalRow = z.infer<typeof salesOutreachDailyCallGoalRowSchema>;

export const salesOutreachTeamSchema = commonReadSchema.extend({
  business_day: salesOutreachBusinessDateSchema,
  is_today: z.boolean(),
  goal_metrics_enabled: z.boolean(),
  goals: salesOutreachTeamGoalsSchema.nullable(),
  goals_unknown_reason: goalsUnknownReasonSchema.nullable(),
  daily_call_goals: z.array(salesOutreachDailyCallGoalRowSchema).nullable(),
  /** P08a-1: the effective roster behind `daily_call_goals`; null while goal metrics are off; optional for an older server. */
  roster: salesOutreachRosterSchema.nullable().optional(),
  distinct_overdue_leads: salesOutreachCadenceMetricSchema,
  quoted_overdue_leads: salesOutreachCadenceMetricSchema,
  unassigned: z.object({ count: count.nullable(), overdue: salesOutreachCadenceMetricSchema }),
  leads_needing_attention: z.object({
    rows: z.array(salesOutreachQueueRowSchema).nullable(),
    limit: z.number().int().min(1).max(100),
    unknown_reason: cadenceUnknownReasonSchema.nullable(),
  }),
  cadence_exposure: z.enum(SALES_OUTREACH_CADENCE_EXPOSURES).nullable(),
  /** Owner-only advanced readiness; null for a Manager. */
  readiness: z
    .object({
      configuration_state: configurationStateSchema,
      activation_blockers: z.array(z.string()),
    })
    .nullable(),
});
export type SalesOutreachTeamDto = z.infer<typeof salesOutreachTeamSchema>;

// ---------------------------------------------------------------------------------------------
// GET /queue
// ---------------------------------------------------------------------------------------------

export const salesOutreachQueueFiltersSchema = z.object({
  queue_scope: z.enum(["assigned", "pool"]).optional(),
  search: z.string().nullable(),
  priority: z.string(),
  workflow: z.enum([...SALES_OUTREACH_QUEUE_WORKFLOWS, "all"]),
  move_date_from: salesOutreachBusinessDateSchema.nullable(),
  move_date_to: salesOutreachBusinessDateSchema.nullable(),
  move_date_unknown: z.enum(SALES_OUTREACH_MOVE_DATE_UNKNOWN_MODES),
  agent_id: salesOutreachAgentIdSchema.nullable(),
  unassigned: z.boolean(),
  state: queueStateEchoSchema,
});

export const salesOutreachQueueSchema = commonReadSchema.extend({
  pool_summary: salesOutreachPoolSummarySchema.optional(),
  filters: salesOutreachQueueFiltersSchema,
  sort: z.enum(SALES_OUTREACH_QUEUE_SORTS),
  direction: z.enum(["asc", "desc"]),
  limit: z.number().int().min(1).max(SALES_OUTREACH_QUEUE_MAX_LIMIT),
  cadence_exposure: z.enum(SALES_OUTREACH_CADENCE_EXPOSURES),
  enforcement_labels: z.boolean(),
  rows: z.array(salesOutreachQueueRowSchema).max(SALES_OUTREACH_QUEUE_MAX_LIMIT),
  next_cursor: z.string().nullable(),
  has_more: z.boolean(),
  counts: z.object({
    projection_pending: count.nullable(),
    excluded_unknown_move_date: count.nullable(),
  }),
});
export type SalesOutreachQueueDto = z.infer<typeof salesOutreachQueueSchema>;

/** The desk's queue request. Absent/null/empty values are omitted; server defaults are not echoed. */
export type SalesOutreachQueueRequest = {
  queue_scope?: "assigned" | "pool" | null;
  search?: string | null;
  /** `all` (default), `unknown` or an observed code such as `0`, `1`, `3`. */
  priority?: string | null;
  workflow?: (typeof SALES_OUTREACH_QUEUE_WORKFLOWS)[number] | "all" | null;
  move_date_from?: string | null;
  move_date_to?: string | null;
  move_date_unknown?: (typeof SALES_OUTREACH_MOVE_DATE_UNKNOWN_MODES)[number] | null;
  agent_id?: string | null;
  unassigned?: boolean | null;
  state?: SalesOutreachQueueState | null;
  sort?: SalesOutreachQueueSort | null;
  direction?: "asc" | "desc" | null;
  cursor?: string | null;
  limit?: number | null;
};

/**
 * The `GET /queue` query for a request: only the server's strict keys, in a fixed order, defaults dropped
 * (`priority=all`, `workflow=all`, `state=needs_contact`, `sort=urgency`, `unassigned=false`). Urgency order is
 * fixed, so `direction` is sent only with another sort; `agent_id` and `unassigned` are mutually exclusive
 * (Unassigned wins). Search is trimmed and capped at the server's 100 characters.
 */
export function salesOutreachQueueQuery(request: SalesOutreachQueueRequest): URLSearchParams {
  const query = new URLSearchParams();
  if (request.queue_scope === "pool") query.set("queue_scope", "pool");
  const search = request.search?.trim().slice(0, 100);
  if (search) query.set("search", search);
  if (request.priority && request.priority !== "all") query.set("priority", request.priority);
  if (request.workflow && request.workflow !== "all") query.set("workflow", request.workflow);
  if (request.move_date_from) query.set("move_date_from", request.move_date_from);
  if (request.move_date_to) query.set("move_date_to", request.move_date_to);
  if (request.move_date_unknown) query.set("move_date_unknown", request.move_date_unknown);
  if (request.unassigned) query.set("unassigned", "true");
  else if (request.agent_id) query.set("agent_id", request.agent_id);
  if (request.state && request.state !== "needs_contact") query.set("state", request.state);
  const sort = request.sort ?? "urgency";
  if (sort !== "urgency") {
    query.set("sort", sort);
    if (sort === "move_date") query.set("direction", "asc");
    else if (request.direction) query.set("direction", request.direction);
  }
  if (request.cursor) query.set("cursor", request.cursor);
  if (request.limit != null) query.set("limit", String(Math.min(SALES_OUTREACH_QUEUE_MAX_LIMIT, Math.max(1, Math.trunc(request.limit)))));
  return query;
}

// ---------------------------------------------------------------------------------------------
// GET /outreach/:id
// ---------------------------------------------------------------------------------------------

const planRowSchema = z.object({
  plan_id: salesOutreachObjectIdSchema,
  kind: z.enum(SALES_OUTREACH_FOLLOWUP_KINDS),
  status: z.enum(SALES_OUTREACH_FOLLOWUP_STATUSES),
  selected_date: salesOutreachBusinessDateSchema.nullable(),
  appointment_at: nullableInstant,
  due_at: instant,
  window_minutes: count.nullable(),
  effective_at: instant,
  ended_at: nullableInstant,
  end_reason: z.string().nullable(),
  revision: count,
});
export type SalesOutreachPlanRow = z.infer<typeof planRowSchema>;

const windowChannelSchema = z.object({
  required: count,
  completed: count,
  /** Null when the cadence runs in shadow and the actor is not the Owner (no missed label). */
  missed: count.nullable(),
  waived: count,
  superseded: count,
  open: count,
});

const catchUpSchema = z.object({ outstanding: z.boolean(), missed_count: count, state: z.string().nullable() });

export const salesOutreachContactEventSchema = z.object({
  event_id: salesOutreachObjectIdSchema,
  channel: z.enum(["call", "sms"]),
  direction: z.enum(["inbound", "outbound"]),
  kind: z.string(),
  event_at: instant,
  business_date: salesOutreachBusinessDateSchema,
  verification: z.string(),
  exclusion_reason: z.string().nullable(),
  actor_agent_id: salesOutreachAgentIdSchema.nullable(),
  actor_agent_name: z.string().nullable(),
  outbound_goal_credit: z.boolean(),
  restricted_at_contact: z.boolean(),
});
export type SalesOutreachContactEvent = z.infer<typeof salesOutreachContactEventSchema>;

export const salesOutreachDetailSchema = commonReadSchema.extend({
  granot_link_available: z.boolean().optional(),
  pool: salesOutreachPoolSchema.nullable().optional(),
  subject: z.object({
    subject_id: salesOutreachSubjectIdSchema,
    lead_model: z.enum(SALES_OUTREACH_LEAD_MODELS),
    status: subjectStatusSchema,
    review_reasons: z.array(z.string()).max(50),
    received_at: nullableInstant,
    received_date: salesOutreachBusinessDateSchema.nullable(),
    received_quality: receivedQualitySchema,
    enrollment: z.object({
      cohort_id: z.string(),
      kind: enrollmentKindSchema,
      enrolled_at: instant,
      activation_at: instant,
    }),
    job_no: z.string().nullable(),
    job_pending: z.boolean(),
    phone: z.string().nullable(),
    name: z.string().nullable(),
    move_date: salesOutreachBusinessDateSchema.nullable(),
    move_date_review: z.enum(SALES_OUTREACH_MOVE_DATE_REVIEWS).nullable(),
  }),
  priority: z.object({
    raw: z.string().nullable(),
    basis: priorityBasisSchema,
    accepted_at: nullableInstant,
    uncertain: z.boolean(),
  }),
  assignment: z.object({
    assigned_agent_id: salesOutreachAgentIdSchema.nullable(),
    assigned_agent_name: z.string().nullable(),
    unassigned: z.boolean(),
    /** Send as `expected_revision` to `PATCH /outreach/:id/assignment`. */
    assignment_revision: count,
    lead_receiver_agent_id: salesOutreachAgentIdSchema.nullable(),
    in_sync: z.boolean(),
  }),
  plan: z.object({
    /** Send as `expected_revision` to the quoted-followup and callback commands. */
    plan_revision: count,
    active: planRowSchema.nullable(),
    history: z.array(planRowSchema).max(50),
  }),
  policy: z.object({
    projection_state: projectionStateSchema,
    exposure: z.enum(SALES_OUTREACH_CADENCE_EXPOSURES).nullable(),
    enforcement_labels: z.boolean(),
    workflow: workflowSchema.nullable(),
    engine_state: z.string().nullable(),
    policy_version: z.string().nullable(),
    configuration_version: z.string().nullable(),
    schedule_day: z.number().int().nullable(),
    period: z
      .object({
        period_id: salesOutreachObjectIdSchema,
        workflow: workflowSchema,
        start_kind: periodStartKindSchema,
        priority: z.string().nullable(),
        started_at: instant,
      })
      .nullable(),
    quoted: z
      .object({
        selected_date: salesOutreachBusinessDateSchema.nullable(),
        first_required_date: salesOutreachBusinessDateSchema.nullable(),
        basis: z.string(),
        plan_id: z.string().nullable(),
      })
      .nullable(),
    callback: z
      .object({ plan_id: z.string(), appointment_at: instant, due_at: instant, outcome: z.string(), fulfilled_by_event_id: z.string().nullable() })
      .nullable(),
    initial_response: z.object({ due_at: nullableInstant, outcome: z.string(), fulfilled_at: nullableInstant }).nullable(),
    advisory_cooldown: z.object({ warning: z.boolean(), unsuccessful_attempts: count }),
    catch_up: z.object({ call: catchUpSchema, sms: catchUpSchema }).nullable(),
    blocked_until: z.object({ call: nullableInstant, sms: nullableInstant }),
    /** Deterministic explanation codes the admin renders as text (no generated text, D01). */
    explanation: z.array(z.object({ code: z.string(), value: z.union([z.string(), z.number()]).nullable() })).max(30),
  }),
  requirements: z.object({ call: salesOutreachChannelSchema, sms: salesOutreachChannelSchema }),
  status_flags: salesOutreachStatusFlagsSchema,
  oldest_actionable_due_at: nullableInstant,
  next_action_due_at: nullableInstant,
  last_interaction_at: nullableInstant,
  shadow_labels: z
    .object({
      call_status: channelStatusSchema,
      sms_status: channelStatusSchema,
      overdue: z.boolean(),
    })
    .nullable(),
  history: z.object({
    window_history: z
      .array(
        z.object({
          business_date: salesOutreachBusinessDateSchema,
          schedule_day: z.number().int().nullable(),
          workflow: workflowSchema.nullable(),
          closed_date: z.boolean(),
          call: windowChannelSchema,
          sms: windowChannelSchema,
        }),
      )
      .max(30),
    window_summary: z
      .object({
        dates: count,
        call_missed: count.nullable(),
        sms_missed: count.nullable(),
      })
      .nullable(),
    missed_labels_hidden: z.boolean(),
    contact_events: z.array(salesOutreachContactEventSchema).max(100),
    contact_events_truncated: z.boolean(),
    assignment_changes: z
      .array(
        z.object({
          applied_at: instant,
          from_agent_id: salesOutreachAgentIdSchema.nullable(),
          to_agent_id: salesOutreachAgentIdSchema.nullable(),
          /** Reviewed rep link name, else the Agent's name; null when that side is unassigned or unknown. */
          from_agent_name: z.string().nullable(),
          to_agent_name: z.string().nullable(),
        }),
      )
      .max(50),
  }),
  restrictions: z
    .array(
      z.object({
        channels: z.array(z.enum(["call", "sms"])),
        until: nullableInstant,
        reason: z.string().nullable(),
        origin: z.enum(["owner", "intelligence"]),
        confirmed: z.boolean(),
      }),
    )
    .max(20),
  computed_as_of: nullableInstant,
  publication_revision: count.nullable(),
});
export type SalesOutreachDetailDto = z.infer<typeof salesOutreachDetailSchema>;

// ---------------------------------------------------------------------------------------------
// GET /live (SSE `event: invalidation`)
// ---------------------------------------------------------------------------------------------

export const salesOutreachLiveChangeSchema = z.object({
  topic: z.enum(SALES_OUTREACH_LIVE_TOPICS),
  subject_ids: z.array(salesOutreachSubjectIdSchema).max(100),
  agent_ids: z.array(salesOutreachAgentIdSchema).max(10),
  business_day: salesOutreachBusinessDateSchema.nullable(),
  revision: count.nullable(),
});
export type SalesOutreachLiveChange = z.infer<typeof salesOutreachLiveChangeSchema>;

export const salesOutreachLiveFrameSchema = z.object({
  version: z.literal(SALES_OUTREACH_LIVE_VERSION),
  contract_version: z.literal(SALES_OUTREACH_CONTRACT_VERSION),
  reason: z.enum(["connect", "reconnect", "change", "clock"]),
  as_of: instant,
  refetch: z.enum(["all", "scoped"]),
  topics: z.array(z.enum(SALES_OUTREACH_LIVE_TOPICS)),
  changes: z.array(salesOutreachLiveChangeSchema).max(200),
});
export type SalesOutreachLiveFrame = z.infer<typeof salesOutreachLiveFrameSchema>;

// ---------------------------------------------------------------------------------------------
// Envelopes and errors
// ---------------------------------------------------------------------------------------------

export const salesOutreachEnvelope = <T extends z.ZodType>(data: T) => z.object({ ok: z.literal(true), data });

/** The refusal envelope; parsed leniently (an unknown code is kept as a string). */
export const salesOutreachErrorEnvelopeSchema = z.object({
  ok: z.literal(false),
  code: z.string(),
  error: z.string().optional(),
  request_id: z.string().optional(),
  issues: z.array(z.object({ path: z.string(), code: z.string(), message: z.string().optional() })).max(50).optional(),
});
export type SalesOutreachErrorEnvelope = z.infer<typeof salesOutreachErrorEnvelopeSchema>;

/** A refused or failed desk call. `code` is the server's code, or `READ_FAILED`/`COMMAND_FAILED` when the body was not an envelope. */
export class SalesOutreachApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId: string | null = null,
    readonly issues: SalesOutreachErrorEnvelope["issues"] = undefined,
  ) {
    super(message);
    this.name = "SalesOutreachApiError";
  }

  /** 403/404: the selected Lead (or the whole scope) is no longer readable; clear it from the cache. */
  get revokesAccess(): boolean {
    return this.status === 403 || this.status === 404;
  }

  /** 503 CONFIGURATION_UNAVAILABLE / PROJECTION_PENDING / SERVICE_UNAVAILABLE: the desk part is unavailable, not empty. */
  get unavailable(): boolean {
    return this.status === 503;
  }
}

export function isSalesOutreachApiError(error: unknown): error is SalesOutreachApiError {
  return error instanceof SalesOutreachApiError;
}

/** Turns any response body into a typed error, leniently (a proxy 401/502 body is not a desk envelope). */
export function salesOutreachErrorFromBody(status: number, body: unknown, fallbackCode: string): SalesOutreachApiError {
  const parsed = salesOutreachErrorEnvelopeSchema.safeParse(body);
  if (parsed.success) {
    return new SalesOutreachApiError(status, parsed.data.code, parsed.data.error ?? parsed.data.code, parsed.data.request_id ?? null, parsed.data.issues);
  }
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  // The generic BFF also carries the server code as `registry_code`.
  const code = typeof record.code === "string" ? record.code : typeof record.registry_code === "string" ? record.registry_code : fallbackCode;
  const message = typeof record.error === "string" ? record.error : code;
  const issues = Array.isArray(record.issues) ? (record.issues as SalesOutreachErrorEnvelope["issues"]) : undefined;
  return new SalesOutreachApiError(status, code, message, typeof record.request_id === "string" ? record.request_id : null, issues);
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** The read answered, but its body does not match the mirror (a server change the admin does not know yet). */
export const SALES_OUTREACH_READ_SHAPE_MISMATCH = "READ_SHAPE_MISMATCH" as const;

/**
 * A desk read through the BFF (`/api/proxy/api/v1/admin/sales-outreach/<path>`). `path` is relative, with its
 * own query (e.g. `queue?state=all_active`). Returns the validated `data`; throws `SalesOutreachApiError` — also
 * when the body does not match the mirror (`READ_SHAPE_MISMATCH`, not retried: the same body fails again), so a
 * view can say the read failed instead of waiting on a skeleton.
 */
export async function salesOutreachRead<T>(path: string, schema: z.ZodType<T>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${SALES_OUTREACH_BFF_PATH}/${path.replace(/^\//, "")}`, { signal, cache: "no-store" });
  const body = await readJson(response);
  if (!response.ok || !body || (body as { ok?: unknown }).ok !== true) {
    throw salesOutreachErrorFromBody(response.status, body, "READ_FAILED");
  }
  const parsed = salesOutreachEnvelope(schema).safeParse(body);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 10).map((issue) => ({ path: issue.path.join("."), code: issue.code, message: issue.message }));
    if (process.env.NODE_ENV === "development") console.warn(`[outreach-desk] ${path} did not match the admin mirror`, issues);
    throw new SalesOutreachApiError(response.status, SALES_OUTREACH_READ_SHAPE_MISMATCH, "The desk read didn't match this version of the admin.", null, issues);
  }
  return parsed.data.data;
}

/** A desk command through the BFF. Every write carries an `Idempotency-Key` (the server refuses without one). */
export async function salesOutreachCommand<T>(
  method: "POST" | "PATCH",
  path: string,
  body: unknown,
  idempotencyKey: string,
  schema: z.ZodType<T>,
): Promise<T> {
  const response = await fetch(`${SALES_OUTREACH_BFF_PATH}/${path.replace(/^\//, "")}`, {
    method,
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(body ?? {}),
  });
  const payload = await readJson(response);
  if (!response.ok || !payload || (payload as { ok?: unknown }).ok !== true) {
    throw salesOutreachErrorFromBody(response.status, payload, "COMMAND_FAILED");
  }
  return salesOutreachEnvelope(schema).parse(payload).data;
}

/** A fresh idempotency key for one user intent (retry the same intent with the same key). */
export function newIdempotencyKey(prefix: string): string {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${random}`.slice(0, 200);
}

/** Relative read paths (append to `salesOutreachRead`). */
export const salesOutreachPaths = {
  performance: (weekStart: string) => withQuery("performance", { week_start: weekStart }),
  capabilities: () => "capabilities",
  repDays: (query: SalesOutreachRepDaysQuery = {}) => withQuery("rep-days", query),
  repMetrics: (query: { agent_id?: string } = {}) => withQuery("rep-metrics", query),
  team: (query: { business_day?: string } = {}) => withQuery("team", query),
  queue: (request: SalesOutreachQueueRequest = {}) => {
    const query = salesOutreachQueueQuery(request).toString();
    return query ? `queue?${query}` : "queue";
  },
  detail: (subjectId: string) => `outreach/${encodeURIComponent(subjectId)}`,
  quotedFollowup: (subjectId: string) => `outreach/${encodeURIComponent(subjectId)}/quoted-followup`,
  callback: (subjectId: string) => `outreach/${encodeURIComponent(subjectId)}/callback`,
  assignment: (subjectId: string) => `outreach/${encodeURIComponent(subjectId)}/assignment`,
  dayOverride: (agentId: string) => `goals/${encodeURIComponent(agentId)}/day-override`,
  configuration: () => "configuration",
  restrictions: (query: { state?: (typeof SALES_OUTREACH_RESTRICTION_STATES)[number]; cursor?: string; limit?: number } = {}) => withQuery("restrictions", query),
  restrictionConfirm: (restrictionId: string) => `restrictions/${encodeURIComponent(restrictionId)}/confirm`,
  restrictionLift: (restrictionId: string) => `restrictions/${encodeURIComponent(restrictionId)}/lift`,
  enrollmentCandidates: (query: { partition: SalesOutreachEnrollmentPartition; cursor?: string; limit?: number }) => withQuery("enrollment/candidates", query),
  enrollmentReport: () => "enrollment/report",
  enrollmentApply: () => "enrollment/apply",
  enrollmentVerify: () => "enrollment/verify",
  /** olr B8: what the lead-change jobs of one New York day decided for Leads that were not subjects (default today). */
  enrollmentAdmissions: (query: { business_day?: string | null } = {}) => withQuery("enrollment/admissions", query),
} as const;

function withQuery(path: string, query: Record<string, string | number | undefined | null>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

// ---------------------------------------------------------------------------------------------
// Commands (salesOutreachCommands.ts)
// ---------------------------------------------------------------------------------------------

const revision = count;
const commandInstant = z.iso.datetime({ offset: true });
const reasonText = z.string().trim().min(1).max(200);

export const salesOutreachQuotedFollowupRequestSchema = z.object({
  expected_revision: revision,
  period_id: salesOutreachObjectIdSchema,
  selected_date: salesOutreachBusinessDateSchema,
  replace_active_plan: z.boolean().optional(),
});
export type SalesOutreachQuotedFollowupRequest = z.infer<typeof salesOutreachQuotedFollowupRequestSchema>;

export const salesOutreachCallbackRequestSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("set"), expected_revision: revision, appointment_at: commandInstant, replace_active_plan: z.boolean().optional() }),
  z.object({ operation: z.literal("reschedule"), expected_revision: revision, appointment_at: commandInstant }),
  z.object({ operation: z.literal("cancel"), expected_revision: revision }),
]);
export type SalesOutreachCallbackRequest = z.infer<typeof salesOutreachCallbackRequestSchema>;

export const salesOutreachAssignmentRequestSchema = z.object({
  expected_revision: revision,
  agent_id: salesOutreachAgentIdSchema.nullable(),
});
export type SalesOutreachAssignmentRequest = z.infer<typeof salesOutreachAssignmentRequestSchema>;

export const salesOutreachDayOverrideRequestSchema = z
  .object({
    expected_revision: z.number().int().min(1),
    business_date: salesOutreachBusinessDateSchema,
    goal: z.number().int().min(0).max(10_000),
    reason: z.enum(["absence", "partial_day"]),
  })
  .refine((o) => o.reason !== "absence" || o.goal === 0, { message: "an absence override has goal 0", path: ["goal"] });
export type SalesOutreachDayOverrideRequest = z.infer<typeof salesOutreachDayOverrideRequestSchema>;

export const salesOutreachRestrictionAddRequestSchema = z.object({
  contact_number_id: salesOutreachObjectIdSchema,
  channels: z
    .array(z.enum(["call", "sms"]))
    .min(1)
    .max(2)
    .refine((c) => new Set(c).size === c.length, "duplicate channel"),
  until: commandInstant.nullable().optional(),
  reason: reasonText,
});
export type SalesOutreachRestrictionAddRequest = z.infer<typeof salesOutreachRestrictionAddRequestSchema>;
export const salesOutreachRestrictionConfirmRequestSchema = z.object({ expected_revision: z.number().int().min(1) });
export const salesOutreachRestrictionLiftRequestSchema = z.object({ expected_revision: z.number().int().min(1), reason: reasonText });

const contract = z.literal(SALES_OUTREACH_CONTRACT_VERSION);

export const salesOutreachPlanSchema = z.object({
  plan_id: salesOutreachObjectIdSchema,
  kind: z.enum(SALES_OUTREACH_FOLLOWUP_KINDS),
  period_id: salesOutreachObjectIdSchema.nullable(),
  selected_date: z.string().nullable(),
  appointment_at: z.string().nullable(),
  appointment_local: z.object({ business_date: z.string(), minute: z.number().int() }).nullable(),
  due_at: z.string(),
  window_minutes: z.number().int().nullable(),
  effective_at: z.string(),
  status: z.literal("active"),
  revision: z.number().int(),
});

export const salesOutreachPlanCommandResponseSchema = z.object({
  contract_version: contract,
  subject_id: salesOutreachObjectIdSchema,
  plan_revision: z.number().int(),
  plan: salesOutreachPlanSchema.nullable(),
  ended_plan: z
    .object({ plan_id: salesOutreachObjectIdSchema, kind: z.enum(SALES_OUTREACH_FOLLOWUP_KINDS), status: z.enum(["replaced", "cancelled"]) })
    .nullable(),
  changed: z.boolean(),
  replayed: z.boolean(),
});
export type SalesOutreachPlanCommandResponse = z.infer<typeof salesOutreachPlanCommandResponseSchema>;

export const salesOutreachAssignmentResponseSchema = z.object({
  contract_version: contract,
  subject_id: salesOutreachObjectIdSchema,
  assigned_agent_id: salesOutreachObjectIdSchema.nullable(),
  previous_agent_id: salesOutreachObjectIdSchema.nullable(),
  assignment_revision: z.number().int(),
  lead_revision: z.number().int(),
  receiver_agent_source: z.literal("manual").nullable(),
  changed: z.boolean(),
  replayed: z.boolean(),
});
export type SalesOutreachAssignmentResponse = z.infer<typeof salesOutreachAssignmentResponseSchema>;

const dayOverride = z.object({ goal: z.number().int(), reason: z.enum(["absence", "partial_day"]) });
export const salesOutreachDayOverrideResponseSchema = z.object({
  contract_version: contract,
  agent_id: salesOutreachObjectIdSchema,
  business_date: z.string(),
  override: dayOverride,
  previous: dayOverride.nullable(),
  revision: z.number().int(),
  version: z.string(),
  changed: z.boolean(),
  replayed: z.boolean(),
});
export type SalesOutreachDayOverrideResponse = z.infer<typeof salesOutreachDayOverrideResponseSchema>;

export const salesOutreachRestrictionSchema = z.object({
  restriction_id: salesOutreachObjectIdSchema,
  contact_number_id: salesOutreachObjectIdSchema,
  channels: z.array(z.enum(["call", "sms"])),
  origin: z.enum(["owner", "intelligence"]),
  state: z.enum(["active", "expired", "resolved"]),
  effective_at: z.string(),
  until: z.string().nullable(),
  reason: z.string().nullable(),
  /** An active AI-origin row no Owner has confirmed: it still blocks until confirmed or lifted. */
  needs_review: z.boolean(),
  confirmed_at: z.string().nullable(),
  confirmed_by: z.string().nullable(),
  resolved_at: z.string().nullable(),
  resolved_by: z.string().nullable(),
  resolution_reason: z.string().nullable(),
  revision: z.number().int(),
});
export type SalesOutreachRestrictionDto = z.infer<typeof salesOutreachRestrictionSchema>;

export const salesOutreachRestrictionCommandResponseSchema = z.object({
  contract_version: contract,
  restriction: salesOutreachRestrictionSchema,
  changed: z.boolean(),
  replayed: z.boolean(),
});
export type SalesOutreachRestrictionCommandResponse = z.infer<typeof salesOutreachRestrictionCommandResponseSchema>;

export const salesOutreachRestrictionsResponseSchema = z.object({
  contract_version: contract,
  as_of: z.string(),
  state: z.enum(SALES_OUTREACH_RESTRICTION_STATES),
  restrictions: z.array(salesOutreachRestrictionSchema),
  next_cursor: salesOutreachObjectIdSchema.nullable(),
});
export type SalesOutreachRestrictionsResponse = z.infer<typeof salesOutreachRestrictionsResponseSchema>;

// ---------------------------------------------------------------------------------------------
// Configuration (salesOutreach.ts value; GET/PATCH /configuration)
// ---------------------------------------------------------------------------------------------

const minuteOfDay = z.number().int().min(0).max(1440);
const isoWeekday = z.number().int().min(1).max(7);
/** A policy or evidence rule: kept as text, so a rule value the mirror does not know survives the Settings PATCH. */
const rule = <const T extends EnumValues>(key: string, values: T) => openEnum(`configuration ${key}`, values).nullable();

/**
 * The configuration value as the Owner's Settings edits it. Every `PATCH /configuration` replaces the whole value,
 * so this schema must never drop or rewrite what the server sent: every object is loose (an unknown key at any
 * level is kept) and every enum is kept as text (`openEnum`). Parsing a value and spreading an edit into it
 * therefore sends back every key the admin does not know yet (lifecycle repair ADM-0, R1).
 */
export const salesOutreachConfigurationValueSchema = z.looseObject({
  controls: z.looseObject({
    desk_enabled: z.boolean(),
    cadence_shadow_enabled: z.boolean(),
    cadence_enforcement_enabled: z.boolean(),
    rep_sms_capture_enabled: z.boolean(),
    goal_metrics_enabled: z.boolean(),
  }),
  transition: z.looseObject({
    legacy_planning_paused: z.boolean(),
    migrated_cohort_id: z.string().nullable(),
    activation_at: nullableInstant,
    intake_admission_enabled: z.boolean(),
    intake_admission_at: nullableInstant,
    intake_admission_watermark: z.string().nullable(),
    backfill_lookback_days: z.number().int().nullable(),
    backfill_include_upcoming_moves: z.boolean().nullable(),
    // olr B6 (D7): event-driven expansion admission; absent = off (server code default).
    expansion_admission_enabled: z.boolean().optional(),
  }),
  cadence: z.looseObject({
    policy_version: z.string().nullable(),
    approval_ref: z.string().nullable(),
    timezone: z.literal(SALES_OUTREACH_TIMEZONE),
    calendar_mode: rule("cadence.calendar_mode", ["new_york_calendar_date"]),
    working_days: z.array(z.looseObject({ iso_weekday: isoWeekday, open_minute: minuteOfDay, close_minute: minuteOfDay })).nullable(),
    holidays: z.array(salesOutreachBusinessDateSchema).nullable(),
    initial_response_working_minutes: z.number().int().nullable(),
    new_days_1_3_calls: z.looseObject({ required: z.number().int(), optional: z.number().int() }).nullable(),
    new_call_slots: z
      .array(z.looseObject({ from_day: z.number().int(), to_day: z.number().int().nullable(), deadline_minutes: z.array(minuteOfDay) }))
      .nullable(),
    new_call_min_spacing_minutes: z.number().int().nullable(),
    sms_cutoff_minute: minuteOfDay.nullable(),
    sms_mode: rule("cadence.sms_mode", ["fixed_sequence"]),
    sms_sequence: z
      .looseObject({ initial_days: z.array(z.number().int()), repeat_from_day: z.number().int(), repeat_every_days: z.number().int() })
      .nullable(),
    quoted_open_minute: minuteOfDay.nullable(),
    quoted_due_minute: minuteOfDay.nullable(),
    quoted_same_day_cutoff_minute: minuteOfDay.nullable(),
    return_to_new_mode: rule("cadence.return_to_new_mode", ["original_age_partial_day"]),
    late_arrival_rule: z
      .looseObject({ two_calls_before_minute: minuteOfDay, one_call_through_minute: minuteOfDay, sms_through_minute: minuteOfDay })
      .nullable(),
    catchup_mode: rule("cadence.catchup_mode", ["one_per_channel"]),
    restriction_clock_rule: rule("cadence.restriction_clock_rule", ["waive_pause_resume_next_working_date"]),
    callback_window_minutes: z.number().int().nullable(),
    callback_mode: rule("cadence.callback_mode", ["explicit_human_appointment"]),
    cooldown_warning_threshold: z.number().int().nullable(),
    cooldown_warning_hours: z.number().int().nullable(),
    cooldown_mode: rule("cadence.cooldown_mode", ["advisory_warning"]),
    assignment_timeline_rule: rule("cadence.assignment_timeline_rule", ["continuous_timeline"]),
    intake_default_rule: z
      .looseObject({
        website_form: openEnum("configuration cadence.intake_default_rule.website_form", ["new", "review"]),
        best_relocation: openEnum("configuration cadence.intake_default_rule.best_relocation", ["new", "review"]),
        ringcentral_call: openEnum("configuration cadence.intake_default_rule.ringcentral_call", ["new", "review"]),
        manual: openEnum("configuration cadence.intake_default_rule.manual", ["new", "review"]),
        granot_created: openEnum("configuration cadence.intake_default_rule.granot_created", ["new", "review"]),
      })
      .nullable(),
    uncertain_priority_rule: rule("cadence.uncertain_priority_rule", ["retain_last_verified"]),
    priority_map: z
      .looseObject({
        codes: z.array(
          z.looseObject({
            code: z.string(),
            workflow: openEnum("configuration cadence.priority_map.codes[].workflow", ["new", "quoted", "daily", "discretion", "closed", "none"]),
            closure_reason: openEnum("configuration cadence.priority_map.codes[].closure_reason", ["granot_booked", "crm_bad_disposition", "crm_dead_disposition"]).nullable(),
          }),
        ),
        unmapped_workflow: openEnum("configuration cadence.priority_map.unmapped_workflow", ["none"]),
        official_booking_workflow: openEnum("configuration cadence.priority_map.official_booking_workflow", ["closed"]),
      })
      .nullable(),
    transition_day_rule: rule("cadence.transition_day_rule", ["partial_day_allowance"]),
    move_date_rule: rule("cadence.move_date_rule", ["review_label_only"]),
    lead_eligibility_rule: rule("cadence.lead_eligibility_rule", ["no_sync_viable_duplicates_excluded"]),
    precedence_rule: rule("cadence.precedence_rule", ["closure_restriction_schedule_priority"]),
    // olr C2c (D-C2c): absent = a subject without a callable number stays active.
    no_contact_number_rule: openEnum("configuration cadence.no_contact_number_rule", SALES_OUTREACH_NO_CONTACT_NUMBER_RULES).optional(),
  }),
  evidence: z.looseObject({
    qualifying_call_rule: rule("evidence.qualifying_call_rule", ["terminal_call_log_attempt"]),
    goal_rep_rule: rule("evidence.goal_rep_rule", ["reviewed_initiator_only"]),
    helping_rep_rule: rule("evidence.helping_rep_rule", ["reviewed_helper_cadence_only"]),
    sms_success_rule: rule("evidence.sms_success_rule", ["sent_or_delivered"]),
    sms_failure_correction_rule: rule("evidence.sms_failure_correction_rule", ["revoke_on_confirmed_failure"]),
    roster_version: z.string().nullable(),
    event_time_rule: rule("evidence.event_time_rule", ["outbound_start_inbound_handled_sms_sent"]),
    operating_window_rule: rule("evidence.operating_window_rule", ["goal_full_date_cadence_open_hours"]),
    originating_inbound_rule: rule("evidence.originating_inbound_rule", ["unique_association_initial_response"]),
    restricted_contact_rule: rule("evidence.restricted_contact_rule", ["history_only_zero_credit"]),
    // olr A0 capture tunables (absent = the server code default, `SALES_OUTREACH_CONFIGURATION_TUNABLES`).
    call_settlement_allowance_minutes: z.number().int().optional(),
    today_coverage_tolerance_minutes: z.number().int().optional(),
    capture_freshness_tolerance_minutes: z.number().int().optional(),
    webhook_silence_minutes: z.number().int().optional(),
    // olr C2d (D-C2d): absent = `number_lead` (All Numbers CONTRACT §3 as built).
    call_association_rule: openEnum("configuration evidence.call_association_rule", SALES_OUTREACH_CALL_ASSOCIATION_RULES).optional(),
  }),
  migration: z.looseObject({
    paused: z.boolean(),
    batch_size: z.number().int(),
    batch_ceiling: z.number().int(),
    interval_seconds: z.number().int(),
    max_batch_bytes: z.number().int().nullable(),
    max_batch_ms: z.number().int().nullable(),
    min_oplog_window_seconds: z.number().int().nullable(),
    warning_oplog_window_seconds: z.number().int().nullable(),
    max_replication_lag_seconds: z.number().int().nullable(),
    max_consumer_lag_seconds: z.number().int().nullable(),
    max_incremental_write_bytes_per_second: z.number().int().nullable(),
    // olr B10 Lead-change tail loop and B2 decision reconcile (absent = the server code default).
    feed_max_passes_per_run: z.number().int().optional(),
    feed_budget_seconds: z.number().int().optional(),
    decision_reconcile_per_run: z.number().int().optional(),
  }),
  goals: z.looseObject({
    roster_version: z.string().nullable(),
    rep_work_schedules: z
      .array(z.looseObject({ agent_id: salesOutreachAgentIdSchema, working_days: z.array(isoWeekday), scheduled_goal: z.number().int().nullable() }))
      .nullable(),
    default_scheduled_goal: z.number().int().nullable(),
    effective_day_overrides: z
      .array(
        z.looseObject({
          agent_id: salesOutreachAgentIdSchema,
          business_date: salesOutreachBusinessDateSchema,
          goal: z.number().int(),
          reason: openEnum("configuration goals.effective_day_overrides[].reason", ["absence", "partial_day"]),
        }),
      )
      .nullable(),
    zero_goal_rule: rule("goals.zero_goal_rule", ["no_goal_today_excluded_from_denominator"]),
    /**
     * olr C1a: which calls count toward the goal, per New York business day, ascending by `from_day`; absent or empty =
     * every outbound call. The server refuses a change to an entry on or before today (`count_scope_not_prospective`).
     */
    count_scope_schedule: z
      .array(z.looseObject({ from_day: z.string(), scope: openEnum("configuration goals.count_scope_schedule[].scope", SALES_OUTREACH_GOAL_COUNT_SCOPES) }))
      .optional(),
    /**
     * P08a-1: who is on the roster. `desk_reps` derives it from the active Agents with a current reviewed link
     * (Accounts); absent = `explicit`, the `rep_work_schedules` list. Off in Settings removes the key.
     */
    roster_rule: openEnum("configuration goals.roster_rule", SALES_OUTREACH_ROSTER_RULES).optional(),
  }),
  /** olr A0/A5: evaluate-drain tunables. An optional namespace: absent = every tunable at its server code default. */
  operations: z
    .looseObject({
      evaluate_drain_max_jobs: z.number().int().optional(),
      evaluate_drain_budget_seconds: z.number().int().optional(),
      evaluate_drain_concurrency: z.number().int().optional(),
    })
    .optional(),
});
export type SalesOutreachConfigurationValue = z.infer<typeof salesOutreachConfigurationValueSchema>;

/** `GET /configuration` (Owner): `value` is null when the stored configuration is unavailable. */
export const salesOutreachConfigurationReadSchema = z.object({
  contract_version: contract,
  as_of: instant,
  timezone: z.literal(SALES_OUTREACH_TIMEZONE),
  configuration_state: configurationStateSchema,
  revision: count,
  version: z.string().nullable(),
  content_hash: z.string().nullable(),
  approval_ref: z.string().nullable(),
  updated_at: nullableInstant,
  updated_by: z.string().nullable(),
  unavailable_reason: z.string().nullable(),
  value: salesOutreachConfigurationValueSchema.nullable(),
  activation_blockers: z.array(z.string()),
});
export type SalesOutreachConfigurationReadDto = z.infer<typeof salesOutreachConfigurationReadSchema>;

/** `PATCH /configuration` body: a full replacement of the value plus the revision the Owner read. */
export const salesOutreachConfigurationPatchSchema = z.object({
  expected_revision: count,
  value: z.unknown(),
});
export type SalesOutreachConfigurationPatch = z.infer<typeof salesOutreachConfigurationPatchSchema>;

export const salesOutreachConfigurationPatchResponseSchema = z.object({
  contract_version: contract,
  revision: count,
  version: z.string(),
  content_hash: z.string(),
  changed: z.boolean(),
  replayed: z.boolean(),
});
export type SalesOutreachConfigurationPatchResponse = z.infer<typeof salesOutreachConfigurationPatchResponseSchema>;

// ---------------------------------------------------------------------------------------------
// Enrollment (salesOutreachEnrollment.ts requests; service result types for responses)
// ---------------------------------------------------------------------------------------------

export const salesOutreachLeadRefSchema = z.object({
  model: z.enum(SALES_OUTREACH_LEAD_MODELS),
  id: z.string().regex(/^[a-fA-F\d]{24}$/),
});
export type SalesOutreachLeadRef = z.infer<typeof salesOutreachLeadRefSchema>;

const cohortId = z.string().trim().regex(/^[A-Za-z0-9:._-]{1,120}$/);
const enrollmentSelectionSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("backfill_scope") }),
  z.object({ mode: z.literal("selected"), lead_refs: z.array(salesOutreachLeadRefSchema).min(1).max(20_000) }),
]);

export const salesOutreachEnrollmentReportRequestSchema = z.object({
  selection: enrollmentSelectionSchema,
  kind: z.enum(["pilot", "expansion"]).optional(),
  cohort_id: cohortId.optional(),
});
export type SalesOutreachEnrollmentReportRequest = z.infer<typeof salesOutreachEnrollmentReportRequestSchema>;

export const salesOutreachEnrollmentApplyRequestSchema = z.object({
  kind: z.enum(["pilot", "expansion"]),
  cohort_id: cohortId,
  lead_refs: z.array(salesOutreachLeadRefSchema).min(1).max(20_000),
  manifest_hash: z.string().regex(/^[a-f\d]{64}$/),
  deadline_seconds: z.number().int().min(0).max(700).optional(),
});
export type SalesOutreachEnrollmentApplyRequest = z.infer<typeof salesOutreachEnrollmentApplyRequestSchema>;

export const salesOutreachEnrollmentVerifyRequestSchema = z.object({ run_key: z.string().trim().regex(/^[A-Za-z0-9:._-]{1,120}$/) });

const enrollmentScopeSchema = z.object({
  mode: enrollmentScopeModeSchema,
  today: z.string(),
  cutoff_date: z.string().optional(),
  lookback_days: z.number().int().optional(),
  include_upcoming_moves: z.boolean().optional(),
});

export const salesOutreachEnrollmentCandidateSchema = z.object({
  lead: salesOutreachLeadRefSchema,
  partition: enrollmentPartitionSchema,
  reason: z.string(),
  workflow: workflowSchema.nullable(),
  priority_raw: z.string().nullable(),
  received_date: z.string().nullable(),
  move_date: z.string().nullable(),
  job_no: z.string().nullable(),
  name: z.string().nullable(),
});
export type SalesOutreachEnrollmentCandidate = z.infer<typeof salesOutreachEnrollmentCandidateSchema>;

export const salesOutreachEnrollmentCandidatesSchema = z.object({
  contract_version: contract,
  as_of: z.string(),
  partition: enrollmentPartitionSchema,
  scope: enrollmentScopeSchema,
  items: z.array(salesOutreachEnrollmentCandidateSchema),
  next_cursor: z.string().nullable(),
  scanned: z.number().int(),
});
export type SalesOutreachEnrollmentCandidatesDto = z.infer<typeof salesOutreachEnrollmentCandidatesSchema>;

export const salesOutreachEnrollmentReportSchema = z.object({
  contract_version: contract,
  mode: z.literal("report"),
  as_of: z.string(),
  kind: enrollmentRunKindSchema,
  cohort_id: z.string(),
  configuration_version: z.string(),
  configuration_revision: z.number().int(),
  algorithm_version: z.union([z.string(), z.number()]),
  scope: enrollmentScopeSchema,
  counts: z.record(z.string(), z.number().int()),
  reasons: z.record(z.string(), z.number().int()),
  lead_refs: z.array(salesOutreachLeadRefSchema),
  manifest_hash: z.string(),
  review: z.array(salesOutreachEnrollmentCandidateSchema),
  review_truncated: z.boolean(),
  writes: z.literal(0),
});
export type SalesOutreachEnrollmentReportDto = z.infer<typeof salesOutreachEnrollmentReportSchema>;

export const salesOutreachEnrollmentApplySchema = z.object({
  contract_version: contract,
  mode: z.literal("apply"),
  run_key: z.string(),
  status: enrollmentApplyStatusSchema,
  activation_at: z.string(),
  manifest_hash: z.string(),
  selected: z.number().int(),
  next_index: z.number().int(),
  batches_this_call: z.number().int(),
  counts: z.record(z.string(), z.number().int()),
  pause_reason: z.string().nullable(),
  replayed: z.boolean(),
});
export type SalesOutreachEnrollmentApplyDto = z.infer<typeof salesOutreachEnrollmentApplySchema>;

export const salesOutreachEnrollmentVerifySchema = z.object({
  contract_version: contract,
  mode: z.literal("verify"),
  run_key: z.string(),
  run_status: enrollmentVerifyStatusSchema,
  complete: z.boolean(),
  consistent: z.boolean(),
  counts: z.record(z.string(), z.number().int()),
  mismatches: z.array(z.object({ lead: salesOutreachLeadRefSchema, problem: z.string() })),
});
export type SalesOutreachEnrollmentVerifyDto = z.infer<typeof salesOutreachEnrollmentVerifySchema>;

/**
 * olr B8 `GET /enrollment/admissions?business_day=` (server `salesOutreachAdmissionsSchema`,
 * `validation/v1/salesOutreachEnrollment.ts`). `not_admitted` and `recent_refusals[].reason` are free text
 * (`closed_priority`, `excluded:duplicate`, `review:<reason>`, …): the admin renders them through its copy map and
 * never raw. A day older than `retention_days` answers 400 `INVALID_INPUT` issue `retention_exceeded`; a future day
 * `business_day_in_future`.
 */
export const salesOutreachAdmissionsSchema = z.object({
  contract_version: contract,
  business_day: salesOutreachBusinessDateSchema,
  as_of: instant,
  timezone: z.literal(SALES_OUTREACH_TIMEZONE),
  retention_days: z.number().int().positive(),
  counts: z.object({
    admitted_intake: count,
    admitted_review: count,
    admitted_expansion: count,
    deferred: count,
    not_admitted: z.record(z.string(), count),
  }),
  recent_refusals: z.array(z.object({ lead: salesOutreachLeadRefSchema, reason: z.string(), at: instant })),
});
export type SalesOutreachAdmissionsDto = z.infer<typeof salesOutreachAdmissionsSchema>;


/** Rep-scoped money read; server owns eligibility, allocation and complete-scope aggregation. */
export const salesOutreachRepMetricsSchema = z.object({
  contract_version: z.literal("sod-v1"),
  as_of: instant,
  timezone: z.literal("America/New_York"),
  agent_id: salesOutreachAgentIdSchema,
  business_day: salesOutreachBusinessDateSchema,
  official_binder: z.object({
    basis: z.literal("gross_own_allocation"),
    today: z.number(), week_to_date: z.number(), last_week: z.number(), last_month: z.number(), all_time: z.number(),
    booking_count: count, missing_amount_count: count, missing_book_date_count: count,
    windows: z.object({
      today: z.object({ from: salesOutreachBusinessDateSchema, to: salesOutreachBusinessDateSchema }),
      week_to_date: z.object({ from: salesOutreachBusinessDateSchema, to: salesOutreachBusinessDateSchema }),
      last_week: z.object({ from: salesOutreachBusinessDateSchema, to: salesOutreachBusinessDateSchema }),
      last_month: z.object({ from: salesOutreachBusinessDateSchema, to: salesOutreachBusinessDateSchema }),
    }),
  }),
  assigned_potential: z.object({
    basis: z.literal("current_assignment_attached_booking_total"),
    known_binder_total: z.number(), eligible_lead_count: count, linked_booking_count: count,
    missing_link_count: count, dangling_link_count: count, missing_amount_count: count,
    mismatched_link_count: count, deduplicated_lead_count: count, ambiguous_identity_count: count,
    coverage: z.enum(["complete", "partial"]),
  }),
});
export type SalesOutreachRepMetricsDto = z.infer<typeof salesOutreachRepMetricsSchema>;

/** Team performance is server-ranked; unknown activity stays null rather than becoming zero. */
const performanceCountSchema = z.number().int().nonnegative();
const performanceDayStateSchema = z.enum(["met", "not_met", "in_progress", "no_goal", "no_texts_due", "pending_data", "upcoming"]);
const performanceCoverageSchema = z.enum(["complete", "partial", "unknown"]);
const performanceRateSchema = z.number().min(0).max(1).nullable();
export const salesOutreachPerformanceSchema = z.object({
  week: z.object({ start: z.string(), end_exclusive: z.string(), through: z.string(), timezone: z.literal("America/New_York") }),
  as_of: z.string(),
  earliest_reliable_dates: z.object({ calls: z.string().nullable(), text_volume: z.string().nullable(), text_requirements: z.string().nullable() }),
  channel_freshness: z.object({ calls: z.string().nullable(), texts: z.string().nullable() }),
  provisional: z.object({ calls: z.boolean(), texts: z.boolean() }),
  rows: z.array(z.object({
    agent_id: z.string(), name: z.string().nullable(), historical_membership_state: z.enum(["active", "historical", "unknown"]),
    calls: z.object({ rank: performanceCountSchema.nullable(), weekly_volume: performanceCountSchema.nullable(), met_days: performanceCountSchema, eligible_days: performanceCountSchema, pending_days: performanceCountSchema, completion_rate: performanceRateSchema, provisional: z.boolean() }),
    texts: z.object({ rank: performanceCountSchema.nullable(), weekly_volume: performanceCountSchema.nullable(), on_time_required: performanceCountSchema, resolved_due_required: performanceCountSchema, pending_requirements: performanceCountSchema, completion_rate: performanceRateSchema, provisional: z.boolean() }),
    days: z.array(z.object({ business_date: z.string(), future: z.boolean(),
      calls: z.object({ actual: performanceCountSchema.nullable(), goal: performanceCountSchema.nullable(), state: performanceDayStateSchema, coverage: performanceCoverageSchema }),
      texts: z.object({ sent: performanceCountSchema.nullable(), on_time_required: performanceCountSchema, resolved_due_required: performanceCountSchema, applicable_required: performanceCountSchema, pending: performanceCountSchema, state: performanceDayStateSchema, coverage: performanceCoverageSchema }),
    })).length(7),
  })),
  unassigned: z.object({ required_text_counts: performanceCountSchema }),
});
export type SalesOutreachPerformanceDto = z.infer<typeof salesOutreachPerformanceSchema>;
export type SalesOutreachPerformanceRow = SalesOutreachPerformanceDto["rows"][number];
