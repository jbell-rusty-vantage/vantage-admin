import test from "node:test";
import assert from "node:assert/strict";
import { guard, validateDraft } from "./contract";
import { pages, pageById, replica } from "./catalog";
import { mergeDraft, observation } from "../../lib/studio";
import { encodePhoto } from "./store";
import { canAccessDashboardPath } from "../auth/authorization";

test("Owner authority, same origin and exact page scope are required", () => {
  const request = (origin: string) =>
    new Request("https://admin.example/api/studio/page/main-root", { method: "PUT", headers: { origin } });
  for (const role of ["admin", "rep", "manager"] as const) {
    assert.equal(canAccessDashboardPath(role, "/studio/view/main-root"), false);
    assert.throws(() => guard(request("https://admin.example"), role));
  }
  assert.throws(() => guard(request("https://other.example"), "owner"));
  assert.throws(() => pageById("unknown"));
  const home = pageById("main-root");
  const proposal = { expected: 0, version: home.version, values: { "text.283d0b50ba3fe9a3": "Our new headline" } };
  assert.deepEqual(validateDraft(home, proposal).values, proposal.values);
  assert.throws(() => validateDraft(pageById("main-es"), proposal));
  for (const values of [
    { source_company: "tbm_leads" },
    { "image.ddaa98b013a60a43": "https://example.com/a.jpg" },
    { phone: "anything" },
  ])
    assert.throws(() => validateDraft(home, { ...proposal, values }));
});
test("replicas contain inert page markup and every placement maps to the saved schema", () => {
  assert.equal(new Set(pages.map((p) => p.id)).size, pages.length);
  for (const page of pages) {
    const html = replica(page);
    assert.doesNotMatch(html, /<(?:script|iframe|object|embed|base)\b|\s(?:href|action|formaction|on\w+)="/i);
    const keys = new Set([...html.matchAll(/data-field="([^"]+)"/g)].map((m) => m[1]));
    for (const key of keys) assert.ok(page.fields[key], page.id + " " + key);
    for (const key in page.fields)
      if (!["title", "description"].includes(key))
        assert.ok(keys.has(key.replace(/\.alt$/, "")), page.id + " " + key);
  }
});
test("only overlapping edits require a choice, including a reset to original", () => {
  const page = pageById("main-root");
  const result = mergeDraft(page, { title: "first" }, {}, { title: "second", description: "keep" });
  assert.deepEqual(result, { values: { description: "keep" }, collisions: ["title"] });
});
test("reject script URLs in research and unsupported image bytes", async () => {
  const row = {
    id: crypto.randomUUID(),
    topic: "test",
    kind: "Competitor",
    source: "",
    notes: "",
    date: "2026-12-01",
    market: "",
    volume: null,
    rank: null,
    wording: "",
  };
  assert.ok(observation.safeParse({ ...row, url: "https://example.com" }).success);
  assert.equal(observation.safeParse({ ...row, url: "javascript:alert(1)" }).success, false);
  await assert.rejects(encodePhoto(Buffer.from("<svg></svg>")));
});
