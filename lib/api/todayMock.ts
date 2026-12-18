/**
 * Local mock mode (`OUTREACH_DESK_MOCK=desk`) for Owner Today (T1): a fictional `GET /api/v1/admin/today/summary` and
 * the Granot operations health read behind Bookings to finish. Read-only, Owner-only like the server. The health
 * answer has two missing bookings, one referral, seven existing-booking reviews and one release, so Bookings to finish
 * reads exactly 3 (the data note's release check 1).
 */
import { GRANOT_LIFECYCLE_FLAG_NAMES } from "./granotLifecycle";
import type { TodaySummary } from "./todaySummary";

const SUMMARY_PATH = /^\/?api\/v1\/admin\/today\/summary$/;
const HEALTH_PATH = /^\/?api\/v1\/admin\/granot-lifecycle\/operations\/health$/;

export function mockTodaySummary(now = new Date()): TodaySummary {
  const pair = (today: number, yesterday: number | null) => ({ today, yesterday_same_time: yesterday });
  return {
    as_of: now.toISOString(),
    time_zone: "America/New_York",
    day: now.toISOString().slice(0, 10),
    comparison_as_of: new Date(now.getTime() - 86_400_000).toISOString(),
    observed_at: now.toISOString(),
    totals: { status: "ok", leads: pair(148, 124), bookings: pair(12, 9), cancellations: pair(2, 3), texts: pair(412, 365) },
    spend: { status: "ok", today_cents: 176_400, yesterday_same_time_cents: 157_500, unpriced_today: 1, unmapped_today: 0 },
    sources: {
      status: "ok",
      rows: [
        { key: "top10_leads", label: "Top10", leads: 48, booked: 4, spend_cents: 67_200, unpriced: 0, unmapped: 0 },
        { key: "tbm_leads", label: "TBM", leads: 36, booked: 3, spend_cents: 54_000, unpriced: 0, unmapped: 0 },
        { key: "main_site", label: "Main site", leads: 28, booked: 2, spend_cents: 0, unpriced: 0, unmapped: 0 },
        { key: "tbm_prime_leads", label: "TBM Prime", leads: 20, booked: 2, spend_cents: 36_000, unpriced: 0, unmapped: 0 },
        { key: "get_movers_leads", label: "GetMovers", leads: 16, booked: 1, spend_cents: 19_200, unpriced: 1, unmapped: 0 },
        { key: "unknown", label: "Unknown source", leads: 2, booked: 0, spend_cents: 0, unpriced: 0, unmapped: 2 },
        { key: "no_lead", label: "No lead (booked directly)", leads: 0, booked: 1, spend_cents: 0, unpriced: 0, unmapped: 0 },
      ],
    },
    // The synthetic Desk roster's ids (tests/outreach-desk/fixtures/synthetic.ts), plus one booking with no identified rep.
    rep_bookings: {
      status: "ok",
      rows: [
        { agent_id: "6650a1b2c3d4e5f607180002", agent_name: "Jamie Park", bookings: 5 },
        { agent_id: "6650a1b2c3d4e5f607180001", agent_name: "Alex Morgan", bookings: 3 },
        { agent_id: "unknown", agent_name: "Unknown rep", bookings: 1 },
      ],
    },
    callbacks_due: { status: "ok", count: 9 },
  };
}

function mockHealth(now = new Date()) {
  return {
    generated_at: now.toISOString(),
    flags: Object.fromEntries(GRANOT_LIFECYCLE_FLAG_NAMES.map((name) => [name, true])),
    activation: { present: true },
    receipts: { by_work_state: {}, due_count: 0, oldest_due_at: null, oldest_due_age_ms: null, claimed_count: 0, expired_claim_count: 0, dead_letter_count: 0 },
    decisions_last_24h: [],
    open_cases: [
      { kind: "booking", mode: "create_missing_booking", count: 2 },
      { kind: "booking", mode: "create_referral_booking", count: 1 },
      { kind: "booking", mode: "review_existing_booking", count: 7 },
      { kind: "release", mode: "review_release", count: 1 },
    ],
    open_discrepancies: [],
    command_conflicts_last_24h: [],
    record_links: { active: 0, disputed: 0 },
    last_queue_run: null,
    last_cron_run: null,
    ringcentral: { state_present: false, last_run_at: null, last_run_status: null, cursor_to: null, lease: { held: false, acquired_at: null, expires_at: null, age_ms: null, expired: false }, last_runtime_ms: null },
    alerts: [],
  };
}

export function mockTodayResponse(input: { role: string; method: string; path: string }): { status: number; body: unknown } | null {
  if (input.method !== "GET") return null;
  if (SUMMARY_PATH.test(input.path)) {
    if (input.role !== "owner") return { status: 403, body: { ok: false, error: "Today's summary is for the Owner only." } };
    return { status: 200, body: { ok: true, data: mockTodaySummary() } };
  }
  if (HEALTH_PATH.test(input.path)) return { status: 200, body: { ok: true, data: mockHealth() } };
  return null;
}
