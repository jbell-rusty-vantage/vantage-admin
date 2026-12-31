/**
 * Conflicts mock: fictional disagreements over the bookings in `recordsMock.ts`, so `/bookings/conflicts` and the
 * forms it opens render in the BFF mock mode (`OUTREACH_DESK_MOCK`, never on Vercel production). Owner only, like the
 * server. Keep as is and its undo hold per process; nothing pretends to save a booking.
 */
import type { BookingCompareOverview, BookingConflict, BookingConflictList, ConflictState, OwnerSide, VantageSide } from "./bookingConflicts";

const PATH = /^\/?api\/v1\/admin\/booking-(compare|conflicts)(?:\/(.+))?$/;
const day = (now: Date, days: number) => new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10);

export function bookingConflictsFixture(now = new Date()): BookingConflict[] {
  const owner = (fields: Partial<OwnerSide>): OwnerSide => ({ rows: [2101], customer: "Taylor Moss", book_date: day(now, -1), agents: ["Ava Lewis"], deposit: 1000, binder: 6120, source: "GetMovers", shape: "single_row", ...fields });
  const casey: VantageSide = { booking_id: "mock-booking-3", job: "5562333", customer: "Casey Miller", book_date: day(now, 0), agents: ["Ava Lewis"], deposit: 500, binder: 2840, total_paid: null, source: "Main site", cancellation: null };
  const taylor: VantageSide = { booking_id: "mock-booking-1", job: "5562377", customer: "Taylor Moss", book_date: day(now, -1), agents: ["Ava Lewis", "Maya Torres"], deposit: 1000, binder: 6120, total_paid: null, source: "GetMovers", cancellation: null };
  const make = (subject: string, kind: BookingConflict["kind"], index: number, fields: Partial<BookingConflict>): BookingConflict => ({
    _id: `${subject}:${kind}`, subject, kind, job: `P${subject}`, details: [], severity: "check", amount_at_stake: 0, other_job: null,
    sides: { owner: null, owner_refunds: [], vantage: null, granot: null }, suggested_fix: null,
    fingerprint: index.toString(16).padStart(64, "a"), state: "open", opened_at: now.toISOString(), updated_at: now.toISOString(), dismissal: null, ...fields,
  });
  return [
    make("5562333", "money", 1, {
      details: ["double"], severity: "money", amount_at_stake: 1420, sides: { owner: owner({ rows: [2144], customer: "Casey Miller", book_date: day(now, 0), deposit: 250, binder: 1420, source: "Main site" }), owner_refunds: [], vantage: casey, granot: null },
      suggested_fix: { action: "update_amounts", label: "", payload: { booking_id: "mock-booking-3", deposit_amount: 250, total_binder_amount: 1420 } },
    }),
    make("5562501", "owner_only", 2, {
      details: ["missing"], severity: "money", amount_at_stake: 890, sides: { owner: owner({ rows: [2150], customer: "Quinn Harper", book_date: day(now, -4), agents: ["Eli Brooks"], deposit: 890, binder: 2300, source: "Top10 Inbounds" }), owner_refunds: [], vantage: null, granot: { job: "P5562501", status: "booked", book_date: null, source: "Top10 Inbounds", rep: "EBROOKS", customer: "Quinn Harper" } },
      suggested_fix: { action: "file_booking", label: "", payload: { job_no: "P5562501", customer: "Quinn Harper", book_date: day(now, -4), deposit_amount: 890, agents: ["Eli Brooks"], source: "Top10 Inbounds" } },
    }),
    make("5562333", "refund", 3, {
      details: ["no_cancellation"], severity: "money", amount_at_stake: 500, sides: { owner: owner({ rows: [2144], customer: "Casey Miller", book_date: day(now, 0), deposit: 500, binder: 2840 }), owner_refunds: [{ row: 77, date: day(now, 0), amount: 500, status: "Refunded" }], vantage: casey, granot: null },
      suggested_fix: { action: "record_cancellation", label: "", payload: { booking_id: "mock-booking-3", cancel_date: day(now, 0), refund_amount: 500 } },
    }),
    make("5562377", "agent", 4, {
      details: ["primary_differs"], amount_at_stake: 1000, sides: { owner: owner({ agents: ["Eli Brooks"] }), owner_refunds: [], vantage: taylor, granot: { job: "P5562377", status: "booked", book_date: null, source: "GetMovers", rep: "ALEWIS", customer: "Taylor Moss" } },
      suggested_fix: { action: "update_agents", label: "", payload: { booking_id: "mock-booking-1", agents: ["Eli Brooks"] } },
    }),
    make("5562377", "source", 6, {
      details: ["vantage_differs_from_granot"], amount_at_stake: 1000, sides: { owner: owner({ source: "GetMovers" }), owner_refunds: [], vantage: taylor, granot: { job: "P5562377", status: "booked", book_date: null, source: "Top10 Forms", rep: "ALEWIS", customer: "Taylor Moss" } },
      suggested_fix: { action: "apply_source", label: "", payload: { booking_id: "mock-booking-1", source_label: "Top10 Forms" } },
    }),
    make("5562290", "source", 5, {
      details: ["owner_differs_no_granot"], amount_at_stake: 300, sides: { owner: owner({ rows: [2098], customer: "Riley Shaw", source: "Top10 Forms" }), owner_refunds: [], vantage: { ...casey, booking_id: "mock-booking-4", job: "5562290", customer: "Riley Shaw", source: "Referral" }, granot: null },
    }),
  ];
}

let decided = new Map<string, BookingConflict>();
export function resetBookingConflictsMock() {
  decided = new Map();
}

export function mockBookingConflictsResponse(input: { role: string; method: string; path: string; query?: string; body?: unknown; now?: Date }): { status: number; body: unknown } | null {
  const match = PATH.exec(input.path);
  if (!match) return null;
  if (input.role !== "owner") return { status: 403, body: { ok: false, error: "Compare is for the Owner only." } };
  const now = input.now ?? new Date();
  const ok = (data: unknown) => ({ status: 200, body: { ok: true, data } });
  if (match[1] === "compare") {
    if (input.method === "POST") return { status: 429, body: { ok: false, registry_code: "too_soon", error: "Compare ran less than 2 minutes ago. Try again shortly." } };
    const at = new Date(now.getTime() - 3 * 3_600_000).toISOString();
    return ok({ enabled: true, conflicts_enabled: true, owner_sheet_connected: true, running: false, attempt: { status: "succeeded", started_at: at, finished_at: at, error: null }, result: { finished_at: at } } satisfies BookingCompareOverview);
  }
  const all = bookingConflictsFixture(now).map((c) => decided.get(c._id) ?? c);
  if (input.method === "GET") {
    const state = (new URLSearchParams(input.query).get("state") ?? "open") as ConflictState;
    const open = all.filter((c) => c.state === "open");
    const open_by_kind: BookingConflictList["counts"]["open_by_kind"] = {};
    for (const c of open) open_by_kind[c.kind] = (open_by_kind[c.kind] ?? 0) + 1;
    return ok({
      state, items: all.filter((c) => c.state === state),
      counts: { by_state: { open: open.length, dismissed: all.length - open.length, resolved: 0 }, open_by_kind, money_at_stake: 2310 },
    } satisfies BookingConflictList);
  }
  const id = decodeURIComponent((match[2] ?? "").replace(/\/decision$/, ""));
  const { action, fingerprint, note } = (input.body ?? {}) as { action?: string; fingerprint?: string; note?: string };
  const current = all.find((c) => c._id === id);
  if (!current) return { status: 404, body: { ok: false, registry_code: "not_found", error: "This conflict no longer exists." } };
  const keep = action === "keep_as_is";
  if (current.fingerprint !== fingerprint || current.state !== (keep ? "open" : "dismissed")) {
    return { status: 409, body: { ok: false, registry_code: "stale", error: "This conflict changed since you opened it. Review it again." } };
  }
  const next: BookingConflict = { ...current, state: keep ? "dismissed" : "open", dismissal: keep ? { fingerprint, at: now.toISOString(), by: { id: "owner", label: "Owner" }, note: note ?? null } : null };
  decided.set(id, next);
  return ok(next);
}
