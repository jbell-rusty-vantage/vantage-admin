import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyBookDraft } from "../components/bookings/book-lead-model";
import { ConflictCard } from "../components/bookings/conflicts/conflict-card";
import { ConflictFixReview } from "../components/bookings/conflicts/conflict-fix-card";
import { CONFLICTS_COPY, FIX_COPY, KIND_LABEL } from "../components/bookings/conflicts/conflicts-copy";
import {
  bookDraftFromConflict, bookingMatchesConflict, conflictFacts, conflictFix, conflictSentence, conflictsUrlUpdate, filterConflicts, fixReview, parseConflictsUrl,
} from "../components/bookings/conflicts/conflicts-model";
import type { AdminRecord } from "../lib/api/admin";
import { CONFLICT_KINDS, type BookingConflict, type ConflictKind } from "../lib/api/bookingConflicts";
import { bookingConflictsFixture, mockBookingConflictsResponse, resetBookingConflictsMock } from "../lib/api/bookingConflictsMock";
import { findOwnerMarkupLeaks } from "../lib/operations-registry/ownerLanguageDeck";
import { canAccessDashboardPath, canProxyVantagePath } from "../server/auth/authorization";

const NOW = new Date("2026-12-22T15:00:00Z");
const all = bookingConflictsFixture(NOW);
const by = (id: string) => structuredClone(all.find((c) => c._id === id)!) as BookingConflict;
const AGENTS = ["Ava Lewis", "Maya Torres", "Eli Brooks"];
const ROSTER = { active: AGENTS, former: ["Sean Doyle"] };
const NO_CHOICE = { primary: "", second: "" };
const record = (fields: Record<string, unknown> = {}) => ({
  _id: "mock-booking-3", job_no: "5562333", book_date: "2026-12-22T00:00:00.000Z", deposit_amount: 500, total_binder_amount: 2840,
  agent_allocations: [{ agent_name_snapshot: "Ava Lewis", binder_amount: 2840 }], ...fields,
}) as unknown as AdminRecord;

test("each conflict reads in plain words, marks what differs and never puts a name in a link", () => {
  const strings = (value: unknown): string[] => typeof value === "string" ? [value] : typeof value === "function" ? [String((value as (...a: unknown[]) => unknown)([1, 2]))]
    : value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
  const details = ["cents", "extra_payment", "double", "half", "swapped", "split", "other", "vantage_on_other_job", "vantage_job_missing", "vantage_on_job_held_by_other_sale",
    "job_holds_other_sale", "same_customer_other_job", "qa_refund", "refund_without_sale", "cancelled_owner_not_refunded", "amount", "partial", "no_cancellation",
    "vantage_differs_from_granot", "owner_sheet_differs", "allocation_differs", "two_job_numbers", "no_job_number"];
  const refunded = by("5562333:refund");
  refunded.sides.vantage!.cancellation = { date: "2026-12-22", refund_amount: 100 };
  const sentences = CONFLICT_KINDS.flatMap((kind) => details.map((d) => conflictSentence({ ...refunded, kind, details: [d], other_job: "P5562999" })));
  for (const line of [...strings([CONFLICTS_COPY, FIX_COPY, KIND_LABEL]), ...sentences]) {
    assert.deepEqual(findOwnerMarkupLeaks(line), [], line);
    assert.equal(line.includes("\u2014"), false, line);
  }
  const marked = (c: BookingConflict) => conflictFacts(c).filter((f) => f.differs).map((f) => f.key);
  assert.deepEqual(marked(by("5562333:money")), ["deposit", "binder"]);
  assert.deepEqual(marked(by("5562377:agent")), ["agents"], "a Granot sign-in name is shown, not compared");
  assert.deepEqual(marked(by("5562501:owner_only")), []);
  assert.deepEqual(all.map((c) => conflictFix(c)?.href ?? null), [
    "/bookings/mock-booking-3?conflict=5562333%3Amoney",
    "/bookings/new?conflict=5562501%3Aowner_only",
    "/cancellations/new?booked_lead=mock-booking-3&conflict=5562333%3Arefund",
    "/bookings/mock-booking-1?conflict=5562377%3Aagent",
    "/bookings/mock-booking-1?conflict=5562377%3Asource",
    null,
  ]);
  assert.equal(conflictFix({ ...by("5562333:money"), suggested_fix: { action: "update_refund", label: "", payload: {} } }), null, "a refund is edited on its cancellation");
});

test("a reviewed fix sends only what changes, with agent shares that add up to the binder", () => {
  const money = by("5562333:money");
  assert.deepEqual(fixReview(money, record(), ROSTER, NO_CHOICE).patch, {
    deposit_amount: 250, total_binder_amount: 1420, agent_allocation_mode: "replace", agent_allocations: [{ agent_name: "Ava Lewis", binder_amount: 1420 }],
  });
  assert.deepEqual(fixReview(money, record({ total_binder_amount: 1420 }), ROSTER, NO_CHOICE).patch, { deposit_amount: 250 }, "the same binder leaves the agents alone");
  assert.deepEqual(fixReview(money, record({ deposit_amount: 250, total_binder_amount: 1420 }), ROSTER, NO_CHOICE).patch, null);
  const split = record({ agent_allocations: [{ agent_name_snapshot: "Ava Lewis", binder_amount: 1420 }, { agent_name_snapshot: "Maya Torres", binder_amount: 1420 }] });
  money.suggested_fix!.payload.total_binder_amount = 1420.01;
  const shares = fixReview(money, split, ROSTER, NO_CHOICE);
  assert.deepEqual([shares.patch!.agent_allocations, shares.note], [[{ agent_name: "Ava Lewis", binder_amount: 710.01 }, { agent_name: "Maya Torres", binder_amount: 710 }], FIX_COPY.splitEvenly]);
  const former = fixReview(money, record(), { active: ["Maya Torres"], former: ["Ava Lewis"] }, NO_CHOICE);
  assert.deepEqual([former.patch!.allow_former_agents, former.blocked, former.note], [true, null, FIX_COPY.formerAgent("Ava Lewis")], "someone who left keeps the credit");
  assert.equal("allow_former_agents" in shares.patch!, false, "asked for only when needed");
  const nobody = fixReview(money, record(), { active: ["Maya Torres"], former: [] }, NO_CHOICE);
  assert.deepEqual([nobody.patch, nobody.blocked], [null, FIX_COPY.unknownAgent("Ava Lewis")]);

  const agent = by("5562377:agent");
  assert.deepEqual(fixReview(agent, record(), ROSTER, { primary: "Eli Brooks", second: "" }).patch, { total_binder_amount: 2840, agent_allocation_mode: "replace", agent_allocations: [{ agent_name: "Eli Brooks", binder_amount: 2840 }] });
  assert.equal(fixReview(agent, record(), ROSTER, NO_CHOICE).patch, null);
  assert.equal(fixReview(agent, record(), ROSTER, { primary: "Sean Doyle", second: "" }).patch!.allow_former_agents, true);
  assert.deepEqual(fixReview(by("5562377:source"), record(), ROSTER, NO_CHOICE).patch, { source_granularity_label: "Top10 Forms" });
  const fix = (action: string, payload: Record<string, unknown>) => fixReview({ ...money, suggested_fix: { action, label: "", payload } } as BookingConflict, record(), ROSTER, NO_CHOICE).patch;
  assert.deepEqual(fix("update_book_date", { book_date: "2026-12-10" }), { book_date: "2026-12-10" });
  assert.deepEqual(fix("change_job_number", { job_no: "P5562999" }), { job_no: "P5562999" });

  assert.equal(bookingMatchesConflict(money, record({ job_no: "P5562333", source_granularity: { label: "Main site" } })), true);
  assert.equal(bookingMatchesConflict(money, record({ source_granularity: { label: "Top10 Forms" } })), false, "the source was changed meanwhile");
  for (const change of [{ deposit_amount: 501 }, { total_binder_amount: 1 }, { book_date: "2026-12-21T00:00:00.000Z" }, { job_no: "5562334" }, { agent_allocations: [] }]) {
    assert.equal(bookingMatchesConflict(money, record(change)), false, JSON.stringify(change));
  }
});

test("Book Lead starts from the sheet, with only the first of several payments and active agents", () => {
  const sale = by("5562501:owner_only");
  const empty = emptyBookDraft("2026-12-22");
  const { draft, notes } = bookDraftFromConflict(sale, empty, AGENTS);
  assert.deepEqual([draft.jobNo, draft.bookDate, draft.deposit, draft.binder, draft.customerName, draft.agent, draft.splitAgent, draft.merchant], ["P5562501", "2026-12-18", "890", "2300", "Quinn Harper", "Eli Brooks", "", ""]);
  assert.deepEqual(notes, [FIX_COPY.sheetSource("Top10 Inbounds")]);
  sale.sides.owner!.shape = "extra_payment_rows";
  const several = bookDraftFromConflict(sale, empty, []);
  assert.deepEqual([several.draft.binder, several.draft.agent], ["", ""]);
  assert.deepEqual(several.notes, [FIX_COPY.severalPayments, FIX_COPY.sheetSource("Top10 Inbounds"), FIX_COPY.agentNotActive("Eli Brooks")]);
});

test("the list filters by kind, job and customer; the address keeps the kind and never the search", () => {
  const ids = (kind: ConflictKind | null, q: string | null) => filterConflicts(all, kind, q).map((c) => c._id);
  assert.equal(ids(null, null).length, 6);
  assert.deepEqual(ids("agent", null), ["5562377:agent"]);
  assert.deepEqual(ids(null, "P5562501"), ["5562501:owner_only"]);
  assert.deepEqual(ids(null, "casey"), ["5562333:money", "5562333:refund"]);
  assert.deepEqual(parseConflictsUrl(new URLSearchParams("state=dismissed&kind=money")), { state: "dismissed", kind: "money" });
  assert.deepEqual(parseConflictsUrl(new URLSearchParams("state=x&kind=y")), { state: "open", kind: null });
  assert.deepEqual(conflictsUrlUpdate({ state: "open", kind: null }), { state: null, kind: null });
});

test("the card and the review render their actions, and a changed booking cannot be saved", () => {
  const card = (c: BookingConflict) => renderToStaticMarkup(createElement(ConflictCard, { conflict: c, onKeep: () => {}, onUndo: () => {} }));
  const open = card(by("5562333:money"));
  for (const text of ["Casey Miller", "Job P5562333", "$1,420.00", "Use the sheet&#x27;s amounts", "Keep as is", "Row 2144", "cf-differs"]) assert.ok(open.includes(text), text);
  const kept = card({ ...by("5562333:money"), state: "dismissed", dismissal: { fingerprint: "a", at: NOW.toISOString(), by: { id: "o", label: "Rusty" }, note: "agreed by phone" } });
  assert.ok(kept.includes("Kept as is by Rusty") && kept.includes("agreed by phone") && kept.includes("Put back on the list") && !kept.includes('data-testid="conflict-fix"'));
  const review = (matches: boolean) => renderToStaticMarkup(createElement(ConflictFixReview, {
    conflict: by("5562333:money"), review: fixReview(by("5562333:money"), record(), ROSTER, NO_CHOICE), choice: null, agents: [], matches, pending: false, error: null, onChoose: () => {}, onSave: () => {},
  }));
  assert.match(review(true), /\$2,840\.00.*\$1,420\.00/);
  assert.doesNotMatch(review(true), /disabled/);
  assert.match(review(false), /changed since the last check[\s\S]*disabled/);
});

test("Conflicts are the Owner's alone, and the preview keeps a decision against its fingerprint", () => {
  for (const role of ["admin", "manager", "rep"] as const) {
    assert.equal(canAccessDashboardPath(role, "/bookings/conflicts"), false, role);
    for (const path of ["api/v1/admin/booking-conflicts?state=open", "api/v1/admin/booking-conflicts/1%3Amoney/decision", "api/v1/admin/booking-compare", "api/v1/admin/booking-compare/runs"]) {
      for (const method of ["GET", "POST"] as const) assert.equal(canProxyVantagePath({ role, method, path }), false, `${role} ${method} ${path}`);
    }
  }
  assert.equal(canAccessDashboardPath("owner", "/bookings/conflicts"), true);
  assert.equal(canProxyVantagePath({ role: "owner", method: "POST", path: "api/v1/admin/booking-conflicts/1%3Amoney/decision" }), true);

  resetBookingConflictsMock();
  const list = "api/v1/admin/booking-conflicts";
  const money = by("5562333:money");
  const send = (action: string, fingerprint: string, role = "owner") => mockBookingConflictsResponse({ role, method: "POST", path: `${list}/${encodeURIComponent(money._id)}/decision`, body: { action, fingerprint } })!.status;
  assert.equal(send("keep_as_is", money.fingerprint, "admin"), 403);
  assert.deepEqual([send("keep_as_is", "0"), send("keep_as_is", money.fingerprint), send("keep_as_is", money.fingerprint), send("undo_keep_as_is", money.fingerprint)], [409, 200, 409, 200]);
  assert.equal(mockBookingConflictsResponse({ role: "owner", method: "GET", path: "api/v1/admin/other" }), null);
  resetBookingConflictsMock();
});
