/** What the server says about a booking's lead: the one it linked, or the ones it only suggests. */
export type BookingLeadSummary = {
  lead_model: "FormLead" | "CallLead";
  lead_id: string;
  name: string | null;
  phone_number: string | null;
  job_no: string | null;
  source: string | null;
  received_at: string | null;
  matched_by: Array<"lead_id" | "job_number" | "phone">;
};

export const NO_LEAD_REASONS = [
  "no_lead_found",
  "lead_id_not_found",
  "several_leads",
  "lead_already_booked",
  "lead_cancelled",
  "duplicate_lead",
  "bad_lead",
  "lead_not_qualified",
  "matching_unavailable",
] as const;
export type NoLeadReason = (typeof NO_LEAD_REASONS)[number];

export type BookingLeadResult = {
  linked: boolean;
  /** Why no lead was linked; null when one was, or when the server gave a reason this version does not know. */
  reason: NoLeadReason | null;
  lead: BookingLeadSummary | null;
  suggestions: BookingLeadSummary[];
  differences: Array<{ field: "job_number" | "source"; booking: string; lead: string }>;
};

const MATCHES = ["lead_id", "job_number", "phone"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function parseLeadSummary(value: unknown): BookingLeadSummary | null {
  if (!isRecord(value)) return null;
  const model = value.lead_model;
  const id = textOrNull(value.lead_id);
  if ((model !== "FormLead" && model !== "CallLead") || !id) return null;
  const matched = Array.isArray(value.matched_by) ? value.matched_by : [];
  return {
    lead_model: model,
    lead_id: id,
    name: textOrNull(value.name),
    phone_number: textOrNull(value.phone_number),
    job_no: textOrNull(value.job_no),
    source: textOrNull(value.source),
    received_at: textOrNull(value.received_at),
    matched_by: MATCHES.filter((match) => matched.includes(match)),
  };
}

export function parseLeadSuggestions(value: unknown): BookingLeadSummary[] {
  return (Array.isArray(value) ? value : []).map(parseLeadSummary).filter((lead): lead is BookingLeadSummary => lead !== null);
}

/** The `lead_result` of a saved booking, or undefined when the server sent none. A malformed part never hides the save. */
export function parseBookingLeadResult(value: unknown): BookingLeadResult | undefined {
  if (!isRecord(value) || typeof value.linked !== "boolean") return undefined;
  return {
    linked: value.linked,
    reason: NO_LEAD_REASONS.find((reason) => reason === value.reason) ?? null,
    lead: parseLeadSummary(value.lead),
    suggestions: parseLeadSuggestions(value.suggestions),
    differences: (Array.isArray(value.differences) ? value.differences : []).flatMap((entry) => {
      if (!isRecord(entry) || (entry.field !== "job_number" && entry.field !== "source")) return [];
      const booking = textOrNull(entry.booking);
      const lead = textOrNull(entry.lead);
      return booking && lead ? [{ field: entry.field, booking, lead }] : [];
    }),
  };
}
