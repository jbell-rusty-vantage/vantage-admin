import test from "node:test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { renderReport, reportSchema } from "../server/insights/report";
import { sendReport, type Recipient } from "../server/insights/delivery";
import { canProxyVantagePath } from "../server/auth/authorization";

const observed = "2026-05-12T19:12:00.000Z";
const now = Date.parse(observed);
const current = {
  range: { start: "2026-05-11", end_exclusive: "2026-05-13", cutoff: observed, partial: true },
  coverage: "full",
  series: [43, 29],
  totals: {
    leads: 72,
    eligible: 69,
    converted: 4,
    net: 5,
    bookings: 6,
    cancellations: 1,
    binder: 5400,
    deposits: 2300,
    refunds: 0,
    spend: 875,
    unpriced: 1,
  },
  texts: { sent: 17, failed: 1, skipped: 2, deferred: 0 },
};
const snapshot = reportSchema.parse({
  version: 1,
  report_id: "c".repeat(64),
  observed,
  unit: "week",
  current,
  prior: {
    ...current,
    range: { ...current.range, start: "2026-05-04", end_exclusive: "2026-05-06", cutoff: "2026-05-05T19:12:00.000Z" },
    series: [36, 18],
    totals: { ...current.totals, leads: 54, net: 3, bookings: 4 },
  },
  reps: [
    { name: "Alex Sample", bookings: 4, binder: 3450 },
    { name: "Jamie Test", bookings: 2, binder: 1950 },
  ],
  sources: [
    { name: "Harbor Forms", leads: 42, converted: 3, spend: 525 },
    { name: "Example Calls", leads: 27, converted: 1, spend: 350 },
  ],
  sites: [
    { site: "harbor.example.test", forms: 17, visits: 365 },
    { site: "sample.example.test", forms: 5, visits: null },
  ],
});

test("a frozen report reproduces both pages after the source changes", async () => {
  const pdf = await renderReport(snapshot);
  assert.equal((await PDFDocument.load(pdf)).getPageCount(), 2);
  current.totals.bookings = 100;
  assert.equal(snapshot.current.totals.bookings, 6);
  assert.deepEqual(await renderReport(snapshot), pdf);
  if (process.env.E2E_WORKSPACE_EVIDENCE) await writeFile(process.env.E2E_WORKSPACE_EVIDENCE + "/performance.pdf", pdf);
});

test("only an Owner may freeze, and only active Owners or Managers may receive a report", async () => {
  const recipient: Recipient = { id: "user1", email: "test@example.test", role: "manager", active: true };
  const calls: RequestInit[] = [];
  const transport: typeof fetch = async (_, init) => {
    calls.push(init!);
    return calls.length === 1 ? new Response("", { status: 503 }) : Response.json({ id: "mock-delivery" });
  };
  const deliver = (user: Recipient, at = now) =>
    sendReport(snapshot, user, transport, { key: "fake", from: "reports@example.test" }, at);
  for (const role of ["admin", "rep", "manager", "owner"] as const) {
    for (const method of ["GET", "POST"] as const)
      assert.equal(canProxyVantagePath({ role, method, path: "/api/v1/admin/insights/reports" }), role === "owner");
  }
  for (const user of [
    { ...recipient, active: false },
    { ...recipient, role: "admin" as const },
    { ...recipient, role: "rep" as const },
  ])
    assert.equal(await deliver(user), 403);
  assert.equal(await deliver(recipient, now + 86400000), 410);
  assert.equal(calls.length, 0);
  assert.equal(await deliver(recipient), 502);
  assert.equal(await deliver(recipient), 200);
  assert.deepEqual(calls[0].headers, calls[1].headers);
  assert.equal(calls[0].body, calls[1].body);
  const message = JSON.parse(String(calls[1].body));
  assert.deepEqual(Buffer.from(message.attachments[0].content, "base64"), Buffer.from(await renderReport(snapshot)));
});
