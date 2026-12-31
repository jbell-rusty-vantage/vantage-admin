/**
 * Local mock mode (`OUTREACH_DESK_MOCK`, never on Vercel production): fictional, read-only Granot booking cases for
 * Bookings to finish and Granot reviews, plus a tiny agent and merchant catalog, so the finish sheet can be checked
 * at every width without a server. The people match the Booking workflows mockup (Alex Parker, Sydney Hall,
 * Olivia Reed, Casey Miller). Writes answer 405: Review and Receipt are covered by render tests.
 */
const ISO = (minutesAgo: number, now: Date) => new Date(now.getTime() - minutesAgo * 60_000).toISOString();

type MockCase = {
  id: string;
  job: string;
  name: string;
  mode: "create_missing_booking" | "create_referral_booking" | "review_existing_booking";
  minutesAgo: number;
  origin: string;
  destination: string;
  estimate: number;
  booking?: { id: string; binder: number; deposit: number };
};

const CASES: MockCase[] = [
  { id: "mock-case-10856", job: "10856", name: "Alex Parker", mode: "create_missing_booking", minutesAgo: 21, origin: "Miami, FL", destination: "Raleigh, NC", estimate: 1850 },
  { id: "mock-case-10857", job: "10857", name: "Sydney Hall", mode: "create_missing_booking", minutesAgo: 55, origin: "Austin, TX", destination: "Denver, CO", estimate: 2300 },
  { id: "mock-case-10858", job: "10858", name: "Olivia Reed", mode: "create_referral_booking", minutesAgo: 90, origin: "Tampa, FL", destination: "Atlanta, GA", estimate: 1450 },
  { id: "mock-case-10850", job: "10850", name: "Casey Miller", mode: "review_existing_booking", minutesAgo: 40, origin: "Orlando, FL", destination: "Charlotte, NC", estimate: 2840, booking: { id: "mock-booking-1", binder: 2760, deposit: 600 } },
];

const SOURCE = { granot_crm_source_id: "mock-source", lead_source_company: "mock-company", source_granularity_id: "mock-feed" };

function listItem(row: MockCase, now: Date) {
  return {
    case_id: row.id,
    kind: "booking",
    state: "open",
    mode: row.mode,
    sequence_number: 1,
    normalized_job_no: row.job,
    job_no: row.job,
    source: { id: "mock-source", label: "TBM Leads" },
    customer_label: row.name,
    latest_action: "booked",
    evidence_count: 1,
    case_revision: 1,
    evidence_revision: 1,
    deterministic_booking: { present: Boolean(row.booking), ...(row.booking ? { id: row.booking.id } : {}) },
    opened_at: ISO(row.minutesAgo, now),
    last_evidence_at: ISO(row.minutesAgo, now),
    case_file_summary: { origin: row.origin, destination: row.destination, pickup: "2026-12-28", total_estimate: row.estimate },
    possible_customer_count: row.job === "10857" ? 2 : 1,
  };
}

function detail(row: MockCase, now: Date) {
  return {
    ...listItem(row, now),
    source_scope: SOURCE,
    evidence: [{ observation_id: `${row.id}-obs`, decision_id: `${row.id}-dec`, captured_at: ISO(row.minutesAgo, now), action: "booked" }],
    observed_context: { section_label: "Granot evidence — not official Vantage values", contact: { name: row.name }, estimate: `$${row.estimate}` },
    contacts: {},
    candidate_search: { available: row.mode === "create_missing_booking", default_scope: "source", all_scope_warning: true },
    official_current: row.booking
      ? {
          booking: {
            id: row.booking.id,
            normalized_job_no: row.job,
            job_no: row.job,
            book_date: "2026-12-14T00:00:00.000Z",
            customer_name: row.name,
            source: "tbm_leads",
            merchant: "Stripe",
            merchant_id: "mock-merchant-stripe",
            deposit_amount: row.booking.deposit,
            total_binder_amount: row.booking.binder,
            agent_allocations: [{ agent_id: "mock-agent-maya", agent_name: "Maya Lopez", binder_amount: row.booking.binder }],
            domain_revision: 3,
          },
        }
      : {},
    official_draft: {},
    timeline: { items: [], next_cursor: null },
    capabilities: { commands: true, referral: row.mode === "create_referral_booking", confirm_cancellation: row.mode === "review_existing_booking", release_cases: false, discrepancies: false },
  };
}

function candidate(id: string, name: string, job: string, patch: Record<string, unknown> = {}) {
  return {
    lead_ref: { model: "FormLead", id },
    customer_label: name,
    contact: { name, phone_number: "5550100001" },
    job_no: job,
    normalized_job_no: job,
    source: { source_company_label: "TBM Leads", source_granularity_label: "Inbound forms" },
    confidence: "high",
    reason_codes: ["job_no"],
    match_method: "job_no",
    in_source_scope: true,
    eligibility: "eligible",
    suggested: true,
    requires_override_reason: false,
    ...patch,
  };
}

const CANDIDATES: Record<string, unknown[]> = {
  "mock-case-10856": [
    candidate("64c0f47e4d8b0e1000000001", "Alex Parker", "10856"),
    candidate("64c0f47e4d8b0e1000000002", "Alex Parker", "10855", { confidence: "medium", suggested: false, match_method: "phone" }),
    candidate("64c0f47e4d8b0e1000000003", "Alexandra Parker", "20991", { confidence: "medium", suggested: false, in_source_scope: false, requires_override_reason: true }),
  ],
  "mock-case-10857": [
    candidate("64c0f47e4d8b0e1000000004", "Sydney Hall", "10857", { confidence: "medium", suggested: false }),
    candidate("64c0f47e4d8b0e1000000005", "Sidney Hall", "10849", { confidence: "medium", suggested: false }),
  ],
};

const CATALOG = {
  agents: [
    { id: "mock-agent-maya", _id: "mock-agent-maya", name: "Maya Lopez", normalized_name: "maya lopez", active: true, created_from: "mock" },
    { id: "mock-agent-eli", _id: "mock-agent-eli", name: "Eli Brooks", normalized_name: "eli brooks", active: true, created_from: "mock" },
    { id: "mock-agent-ava", _id: "mock-agent-ava", name: "Ava Lewis", normalized_name: "ava lewis", active: false, created_from: "mock" },
  ],
  merchants: [
    { id: "mock-merchant-stripe", _id: "mock-merchant-stripe", name: "Stripe", normalized_name: "stripe", active: true, created_from: "mock" },
    { id: "mock-merchant-square", _id: "mock-merchant-square", name: "Square", normalized_name: "square", active: true, created_from: "mock" },
  ],
};

const CASES_PATH = /^\/?api\/v1\/admin\/granot-lifecycle\/cases$/;
const CASE_PATH = /^\/?api\/v1\/admin\/granot-lifecycle\/cases\/([^/]+)(?:\/(candidates|creating-observation))?$/;
const CATALOG_PATH = /^\/?api\/v1\/admin\/catalog\/(agents|merchants)$/;
const WRITE_PATH = /^\/?api\/v1\/admin\/granot-lifecycle\/(booking|release)-cases\//;

export function mockGranotCasesResponse(input: { method: string; path: string; query: string; now?: Date }): { status: number; body: unknown } | null {
  const now = input.now ?? new Date();
  const ok = (data: unknown) => ({ status: 200, body: { ok: true, data } });
  if (WRITE_PATH.test(input.path) && input.method !== "GET") return { status: 405, body: { ok: false, error: "The local preview is read-only." } };
  const catalog = CATALOG_PATH.exec(input.path);
  if (catalog && input.method === "GET") return ok({ items: CATALOG[catalog[1] as "agents" | "merchants"].filter((item) => item.active || input.query?.includes("include_inactive=true")) });
  if (CASES_PATH.test(input.path) && input.method === "GET") {
    const params = new URLSearchParams(input.query);
    const items = params.get("state") === "resolved" ? [] : CASES.map((row) => listItem(row, now));
    return ok({ items, next_cursor: null });
  }
  const one = CASE_PATH.exec(input.path);
  if (!one || input.method !== "GET") return null;
  const row = CASES.find((entry) => entry.id === decodeURIComponent(one[1]));
  if (!row) return { status: 404, body: { ok: false, error: "Not found." } };
  if (one[2] === "candidates") return ok({ items: CANDIDATES[row.id] ?? [], next_cursor: null });
  if (one[2] === "creating-observation") {
    return ok({
      case_id: row.id,
      job_no: row.job,
      normalized_job_no: row.job,
      observation_id: `${row.id}-obs`,
      receipt_id: `${row.id}-rcpt`,
      captured_at: ISO(row.minutesAgo, now),
      booking_action: "booked",
      evidence_action: "booked",
      selection: "preferred_booked",
      observation: {
        observation_id: `${row.id}-obs`,
        receipt_id: `${row.id}-rcpt`,
        captured_at: ISO(row.minutesAgo, now),
        payload_event_type_raw: "Booked",
        identity: { job_no_raw: row.job },
        contact: { first_name: row.name.split(" ")[0], last_name: row.name.split(" ")[1], phone_raw: "(555) 010-0001" },
        move: { origin: { city: row.origin.split(", ")[0], state: row.origin.split(", ")[1] }, destination: { city: row.destination.split(", ")[0], state: row.destination.split(", ")[1] } },
        display_money: { estimate: { canonical: `$${row.estimate.toLocaleString("en-US")}.00` }, payment: { canonical: "$250.00" } },
      },
      granot_statement: null,
    });
  }
  return ok(detail(row, now));
}
