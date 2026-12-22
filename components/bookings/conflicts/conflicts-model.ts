/**
 * Bookings → Conflicts, the pure half: what a conflict says, which facts it compares, where its button goes, and the
 * exact update a reviewed fix sends. The binder and the agents always travel together: the server refuses a binder
 * that is not the sum of its agents' shares.
 */
import type { UrlStateUpdate } from "@/lib/api/url-state-update";
import type { AdminRecord } from "@/lib/api/admin";
import { CONFLICT_KINDS, type BookingConflict, type ConflictKind, type ConflictState } from "@/lib/api/bookingConflicts";
import { splitBinderEvenly } from "@/lib/booking/splitBinderEvenly";
import { formatMoney } from "@/components/ui/crm/format";
import { agentShares, bookDateText } from "../booking-card-model";
import { sameJob, type BookDraft } from "../book-lead-model";
import { CONFLICTS_COPY as COPY, FIX_COPY } from "./conflicts-copy";

export const CONFLICTS_PATH = "/bookings/conflicts";
export const PAGE_SIZE = 50;

const money = (value: number | null | undefined) => (typeof value === "number" ? formatMoney(value, { cents: true }) : "—");
const day = (value: string | null | undefined) => (value ? bookDateText({ book_date: value } as unknown as AdminRecord) : "—");
const same = (a: number, b: number) => Math.abs(a - b) < 0.005;
const plain = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");

// ---------------------------------------------------------------------------------------------------------------
// URL state

export type ConflictsUrlState = { state: ConflictState; kind: ConflictKind | null };

export function parseConflictsUrl(source: { get(name: string): string | null }): ConflictsUrlState {
  const state = source.get("state"), kind = source.get("kind");
  return {
    state: state === "dismissed" || state === "resolved" ? state : "open",
    kind: CONFLICT_KINDS.includes(kind as ConflictKind) ? (kind as ConflictKind) : null,
  };
}

export function conflictsUrlUpdate(patch: Partial<ConflictsUrlState>): UrlStateUpdate {
  return {
    ...("state" in patch ? { state: patch.state && patch.state !== "open" ? patch.state : null } : {}),
    ...("kind" in patch ? { kind: patch.kind ?? null } : {}),
  };
}

/** The customer search stays on the page: names do not belong in a web address. */
export function filterConflicts(items: readonly BookingConflict[], kind: ConflictKind | null, q: string | null): BookingConflict[] {
  const text = plain(q ?? "");
  const digits = text.replace(/\D/g, "");
  return items.filter((c) => {
    if (kind && c.kind !== kind) return false;
    if (!text) return true;
    if (digits.length >= 3 && [c.subject, c.other_job].some((job) => job?.replace(/\D/g, "").includes(digits))) return true;
    return [c.sides.owner?.customer, c.sides.vantage?.customer, c.sides.granot?.customer].some((name) => name && plain(name).includes(text));
  });
}

// ---------------------------------------------------------------------------------------------------------------
// What a conflict says

export function conflictCustomer(c: BookingConflict): string {
  return c.sides.vantage?.customer || c.sides.owner?.customer || c.sides.granot?.customer || "Unnamed customer";
}

export function conflictSentence(c: BookingConflict): string {
  const has = (detail: string) => c.details.includes(detail);
  const { owner, vantage, owner_refunds } = c.sides;
  const refunded = money(owner_refunds.reduce((sum, row) => sum + row.amount, 0) || owner?.deposit);
  const other = c.other_job ? `job ${c.other_job}` : "another job";
  switch (c.kind) {
    case "money":
      if (has("cents")) return "The amounts differ by a dollar or less.";
      if (has("extra_payment")) return "The sheet has more than one payment. Vantage holds only the first.";
      if (has("double")) return "Vantage has twice the amount on the sheet.";
      if (has("half")) return "Vantage has half the amount on the sheet.";
      if (has("swapped")) return "The deposit and the binder are swapped.";
      if (has("split")) return "The sheet splits this sale between two agents. Vantage holds one part.";
      return "The amounts do not match.";
    case "owner_only": return "This sale is on the sheet but not in Vantage.";
    case "vantage_only": return "This booking is in Vantage but not on the sheet.";
    case "granot_only": return "Granot shows this job as booked. Vantage and the sheet do not have it.";
    case "granot_status": return "Granot released this job. The booking is still active in Vantage.";
    case "auto_sale": return "This is on the Auto Deals tab, but Vantage holds it as a moving booking.";
    case "same_sale_other_job":
      if (has("vantage_on_other_job")) return `Vantage has this same sale on ${other}.`;
      if (has("vantage_job_missing")) return "Vantage has this same sale without a job number.";
      if (has("vantage_on_job_held_by_other_sale")) return `Vantage has this same sale on ${other}, which the sheet gives to a different customer. Fix this one first.`;
      if (has("job_holds_other_sale")) return `Vantage uses this job number for a different customer's sale. Fix ${other} first.`;
      return `The same customer is booked on ${other}. It may be one sale or two.`;
    case "refund":
      if (has("qa_refund") && c.details.length === 1) return "The refund on the sheet is for a QA charge, not the booking.";
      if (has("refund_without_sale")) return "The Refunds tab has this job, but there is no sale for it.";
      if (has("cancelled_owner_not_refunded")) return "Vantage has a cancellation. The sheet shows no refund.";
      if (has("amount")) return `The sheet refunded ${refunded}. The cancellation in Vantage says ${money(vantage?.cancellation?.refund_amount)}.`;
      if (has("partial")) return `The sheet refunded ${refunded} of ${money(owner?.deposit ?? vantage?.deposit)}. Is the booking cancelled, or was part of it returned?`;
      return `The sheet refunded ${refunded}. Vantage has no cancellation.`;
    case "source":
      if (has("vantage_differs_from_granot")) return "Granot has a different source than Vantage.";
      if (has("owner_sheet_differs")) return "Vantage and Granot agree. The sheet has a different source.";
      return "The sheet and Vantage have different sources, and Granot has none to settle it.";
    case "agent": return has("allocation_differs") ? "The agents sharing this sale do not match." : "The sheet credits a different agent.";
    case "book_date": return "The book dates are more than 3 days apart.";
    case "customer_name": return "The customer names do not match.";
    case "owner_data_issue":
      if (has("two_job_numbers")) return "The job number cell on the sheet has two numbers.";
      if (has("no_job_number")) return "The job number cell on the sheet has no job number.";
      return "An amount on the sheet looks like a typing mistake.";
  }
}

export type ConflictFact = { key: keyof typeof COPY.facts; vantage: string | null; granot: string | null; owner: string | null; differs: boolean };

const FACTS_FOR: Record<ConflictKind, ReadonlyArray<ConflictFact["key"]>> = {
  money: ["deposit", "binder", "agents"],
  source: ["source"],
  agent: ["agents"],
  book_date: ["date"],
  customer_name: ["customer"],
  refund: ["deposit", "refund"],
  granot_status: ["status", "deposit"],
  owner_only: ["customer", "date", "deposit", "binder", "agents", "source"],
  vantage_only: ["customer", "date", "deposit", "binder", "agents", "source"],
  granot_only: ["customer", "date", "source"],
  auto_sale: ["customer", "date", "deposit", "agents"],
  same_sale_other_job: ["job", "customer", "date", "deposit"],
  owner_data_issue: ["job", "customer", "date", "deposit", "binder"],
};

/** The rows of the three-side table: only the facts this kind is about, the disagreeing ones marked. */
export function conflictFacts(c: BookingConflict): ConflictFact[] {
  const { owner: o, vantage: v, granot: g, owner_refunds } = c.sides;
  const refund = owner_refunds.length ? money(owner_refunds.reduce((sum, row) => sum + row.amount, 0)) : null;
  const all: Record<ConflictFact["key"], Omit<ConflictFact, "key" | "differs">> = {
    job: { vantage: v && (v.job ?? "None"), granot: g && g.job, owner: o && c.job },
    customer: { vantage: v && v.customer, granot: g && g.customer, owner: o && o.customer },
    date: { vantage: v && day(v.book_date), granot: g?.book_date ? day(g.book_date) : null, owner: o && day(o.book_date) },
    deposit: { vantage: v && money(v.total_paid ?? v.deposit), granot: null, owner: o && money(o.deposit) },
    binder: { vantage: v && money(v.binder), granot: null, owner: o && money(o.binder) },
    agents: { vantage: v && v.agents.join(", "), granot: g && g.rep, owner: o && o.agents.join(", ") },
    source: { vantage: v && v.source, granot: g && g.source, owner: o && o.source },
    refund: { vantage: v && (v.cancellation ? money(v.cancellation.refund_amount) : "Not cancelled"), granot: null, owner: refund },
    status: { vantage: v && (v.cancellation ? COPY.cancelled : "Active"), granot: g && g.status, owner: null },
  };
  return FACTS_FOR[c.kind].map((key) => {
    const row = all[key];
    // A Granot sign-in name never equals an agent's name, so it informs without being marked.
    const compared = (key === "agents" ? [row.vantage, row.owner] : [row.vantage, row.granot, row.owner]).filter((x): x is string => Boolean(x));
    return { key, ...row, differs: new Set(compared.map(plain)).size > 1 };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The button

const withConflict = (path: string, c: BookingConflict, extra: Record<string, string> = {}) =>
  `${path}?${new URLSearchParams({ ...extra, conflict: c._id })}`;

/** Where the fix is made. Links carry the conflict's id only; the form reads the values itself. */
export function conflictFix(c: BookingConflict): { label: string; href: string } | null {
  const fix = c.suggested_fix;
  const booking = c.sides.vantage ? `/bookings/${encodeURIComponent(c.sides.vantage.booking_id)}` : null;
  switch (fix?.action) {
    case "file_booking": return { label: "File booking", href: withConflict("/bookings/new", c) };
    case "update_amounts": return booking ? { label: "Use the sheet's amounts", href: withConflict(booking, c) } : null;
    case "update_agents": return booking ? { label: "Use the sheet's agents", href: withConflict(booking, c) } : null;
    case "update_book_date": return booking ? { label: "Use the sheet's date", href: withConflict(booking, c) } : null;
    case "change_job_number": return booking ? { label: "Change job number", href: withConflict(booking, c) } : null;
    case "apply_source": return booking ? { label: "Use Granot's source", href: withConflict(booking, c) } : null;
    case "record_cancellation":
      return c.sides.vantage && !c.sides.vantage.cancellation
        ? { label: "Record cancellation", href: withConflict("/cancellations/new", c, { booked_lead: c.sides.vantage.booking_id }) } : null;
    // A refund is edited on its cancellation, so it opens the booking instead of promising a fix.
    default: return null;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The review on the booking page

export type FixRow = { label: string; now: string; next: string };
export type AgentChoice = { primary: string; second: string };
export type AgentRoster = { active: readonly string[]; former: readonly string[] };
export type FixReview = {
  rows: FixRow[];
  patch: Record<string, unknown> | null;
  /** Why it cannot be saved as it stands. */
  blocked: string | null;
  note: string | null;
};

/** The agent on this list the sheet's name means, or "" when it is none of them. */
export function matchAgent(name: string | undefined, agents: readonly string[]): string {
  return (name && agents.find((agent) => plain(agent) === plain(name))) || "";
}

/** The booking is still the one the check read; otherwise a fix could overwrite someone's newer change. */
export function bookingMatchesConflict(c: BookingConflict, record: AdminRecord): boolean {
  const v = c.sides.vantage;
  if (!v) return false;
  const shares = agentShares(record).map((share) => plain(share.name));
  const source = (record.source_granularity as { label?: unknown } | null | undefined)?.label;
  return (
    (typeof source !== "string" || plain(source) === plain(v.source)) &&
    same(Number(record.deposit_amount), v.deposit) &&
    same(Number(record.total_binder_amount), v.binder) &&
    String(record.book_date ?? "").slice(0, 10) === v.book_date &&
    sameJob(String(record.job_no ?? ""), v.job ?? "") &&
    shares.length === v.agents.length
  );
}

export function fixReview(c: BookingConflict, record: AdminRecord, roster: AgentRoster, choice: AgentChoice): FixReview {
  const payload = c.suggested_fix?.payload ?? {};
  const current = agentShares(record).map((share) => share.name);
  const binder = Number(record.total_binder_amount);
  const none = { note: null, blocked: null };
  const allocations = (names: string[], total: number) => {
    const shares = splitBinderEvenly(total, names.length === 2 ? 2 : 1);
    return {
      agent_allocation_mode: "replace",
      agent_allocations: names.map((agent_name, i) => ({ agent_name, binder_amount: shares[i]! })),
      // The server credits someone who has left only when asked to, and only for the Owner.
      ...(left(names).length ? { allow_former_agents: true } : {}),
    };
  };
  const left = (names: string[]) => names.filter((name) => !matchAgent(name, roster.active) && matchAgent(name, roster.former));
  const unknown = (names: string[]) => names.filter((name) => !matchAgent(name, roster.active) && !matchAgent(name, roster.former));
  const notes = (names: string[]) =>
    [names.length === 2 ? FIX_COPY.splitEvenly : "", left(names).length ? FIX_COPY.formerAgent(left(names).join(" and ")) : ""].filter(Boolean).join(" ") || null;

  switch (c.suggested_fix?.action) {
    case "update_amounts": {
      const deposit = Number(payload.deposit_amount), total = Number(payload.total_binder_amount);
      const rows: FixRow[] = [], patch: Record<string, unknown> = {};
      if (!same(deposit, Number(record.deposit_amount))) {
        rows.push({ label: COPY.facts.deposit, now: money(Number(record.deposit_amount)), next: money(deposit) });
        patch.deposit_amount = deposit;
      }
      if (same(total, binder)) return { ...none, rows, patch: rows.length ? patch : null };
      rows.push({ label: COPY.facts.binder, now: money(binder), next: money(total) });
      if (current.length > 2 || !current.length) return { rows, patch: null, note: null, blocked: FIX_COPY.tooManyAgents };
      const missing = unknown(current);
      if (missing.length) return { rows, patch: null, note: null, blocked: FIX_COPY.unknownAgent(missing.join(" and ")) };
      return { rows, patch: { ...patch, total_binder_amount: total, ...allocations(current, total) }, blocked: null, note: notes(current) };
    }
    case "update_agents": {
      const names = [choice.primary, choice.second].filter(Boolean);
      const rows = [{ label: COPY.facts.agents, now: current.join(", ") || "—", next: names.join(", ") || "—" }];
      const ready = Boolean(choice.primary) && choice.primary !== choice.second;
      return { rows, patch: ready ? { total_binder_amount: binder, ...allocations(names, binder) } : null, blocked: null, note: notes(names) };
    }
    case "update_book_date":
      return { ...none, rows: [{ label: COPY.facts.date, now: day(String(record.book_date ?? "").slice(0, 10)), next: day(String(payload.book_date)) }], patch: { book_date: payload.book_date } };
    case "change_job_number":
      return { ...none, rows: [{ label: COPY.facts.job, now: String(record.job_no ?? "").trim() || "None", next: String(payload.job_no) }], patch: { job_no: payload.job_no } };
    case "apply_source":
      return {
        rows: [{ label: COPY.facts.source, now: c.sides.vantage?.source || "—", next: String(payload.source_label) }],
        patch: { source_granularity_label: payload.source_label }, blocked: null, note: FIX_COPY.sourceNote,
      };
    default:
      return { ...none, rows: [], patch: null };
  }
}

/** Book Lead filled from the sheet (or Granot). The merchant and the lead are always chosen by a person. */
export function bookDraftFromConflict(c: BookingConflict, empty: BookDraft, active: readonly string[]): { draft: BookDraft; notes: string[] } {
  const { owner, granot } = c.sides;
  const payload = c.suggested_fix?.payload ?? {};
  const single = owner !== null && !["extra_payment_rows", "mixed_multi_row"].includes(owner.shape);
  const names = owner?.agents ?? [];
  const unknown = names.filter((name) => !matchAgent(name, active));
  const source = owner?.source || granot?.source;
  return {
    draft: {
      ...empty,
      bookDate: typeof payload.book_date === "string" ? payload.book_date : empty.bookDate,
      jobNo: typeof payload.job_no === "string" ? payload.job_no : "",
      jobTouched: true,
      deposit: typeof payload.deposit_amount === "number" ? String(payload.deposit_amount) : "",
      binder: single ? String(owner.binder) : "",
      customerName: owner?.customer || granot?.customer || "",
      agent: matchAgent(names[0], active),
      splitAgent: matchAgent(names[1], active),
    },
    notes: [
      ...(owner && !single ? [FIX_COPY.severalPayments] : []),
      ...(source ? [FIX_COPY.sheetSource(source)] : []),
      ...(unknown.length ? [FIX_COPY.agentNotActive(unknown.join(" and "))] : []),
    ],
  };
}
