"use client";
/**
 * Booking conflicts (Bookings → Conflicts): every disagreement between Vantage, Granot and the Owner's Booked Deals
 * sheet, and the daily check that finds them. Server: `/api/v1/admin/booking-conflicts` and
 * `/api/v1/admin/booking-compare` (its `docs/knowledge/services/booking-compare.md`). Owner only.
 */
import { registryRequestJson } from "./registryRequest";

export type ConflictState = "open" | "dismissed" | "resolved";
/** In the order the kind chips show. */
export const CONFLICT_KINDS = [
  "money", "owner_only", "same_sale_other_job", "refund", "source", "agent", "book_date", "vantage_only", "auto_sale",
  "granot_status", "granot_only", "customer_name", "owner_data_issue",
] as const;
export type ConflictKind = (typeof CONFLICT_KINDS)[number];
export type ConflictFixAction =
  | "file_booking" | "change_job_number" | "update_amounts" | "apply_source" | "update_agents" | "update_book_date"
  | "record_cancellation" | "update_refund";

export type OwnerSide = { rows: number[]; customer: string; book_date: string; agents: string[]; deposit: number; binder: number; source: string; shape: string };
export type VantageSide = {
  booking_id: string; job: string | null; customer: string; book_date: string; agents: string[]; deposit: number; binder: number;
  total_paid: number | null; source: string; cancellation: { date: string; refund_amount: number } | null;
};
export type GranotSide = { job: string; status: string | null; book_date: string | null; source: string | null; rep: string | null; customer: string | null };

export type BookingConflict = {
  /** `<job>:<kind>` */
  _id: string;
  subject: string;
  kind: ConflictKind;
  job: string | null;
  details: string[];
  severity: "money" | "check" | "info";
  amount_at_stake: number;
  other_job: string | null;
  sides: { owner: OwnerSide | null; owner_refunds: Array<{ row: number; date: string; amount: number; status: string }>; vantage: VantageSide | null; granot: GranotSide | null };
  suggested_fix: { action: ConflictFixAction; label: string; payload: Record<string, unknown> } | null;
  fingerprint: string;
  state: ConflictState;
  opened_at: string;
  updated_at: string;
  dismissal: { fingerprint: string; at: string; by: { id: string; label: string }; note: string | null } | null;
};

export type BookingConflictList = {
  state: ConflictState;
  items: BookingConflict[];
  counts: { by_state: Record<ConflictState, number>; open_by_kind: Partial<Record<ConflictKind, number>>; money_at_stake: number };
};

export type BookingCompareOverview = {
  enabled: boolean;
  conflicts_enabled: boolean;
  owner_sheet_connected: boolean;
  running: boolean;
  attempt: { status: string; started_at: string; finished_at: string | null; error: { code: string; message: string } | null } | null;
  result: { finished_at: string } | null;
};

const CONFLICTS = "api/v1/admin/booking-conflicts";
const COMPARE = "api/v1/admin/booking-compare";

export const fetchBookingConflicts = (state: ConflictState = "open") =>
  registryRequestJson<BookingConflictList>(`${CONFLICTS}?state=${state}`);

export const fetchBookingCompare = () => registryRequestJson<BookingCompareOverview>(COMPARE);

/** Runs the check now: a few seconds, at most once every 2 minutes. */
export const runBookingCompare = () => registryRequestJson<unknown>(`${COMPARE}/runs`, { method: "POST" });

/** A conflict whose facts moved since `fingerprint` was read answers 409 (`registryCode` "stale"). */
export const decideBookingConflict = (conflict: Pick<BookingConflict, "_id" | "fingerprint">, action: "keep_as_is" | "undo_keep_as_is", note?: string) =>
  registryRequestJson<BookingConflict>(`${CONFLICTS}/${encodeURIComponent(conflict._id)}/decision`, {
    method: "POST",
    body: JSON.stringify({ action, fingerprint: conflict.fingerprint, ...(note?.trim() ? { note: note.trim() } : {}) }),
  });
