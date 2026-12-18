import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QueueRow } from "../../components/outreach-desk/views/my-view";
import { AttentionRow } from "../../components/outreach-desk/views/team-view";
import { History } from "../../components/outreach-desk/views/activity-view";
import { LeadPanel } from "../../components/outreach-desk/views/lead-panel";
import { GranotLinkButton } from "../../components/outreach-desk/views/granot-link-button";
import { GranotSessionContext, GranotSessionPilot } from "../../components/outreach-desk/views/granot-session-pilot";
import { GRANOT_SESSION_PILOT_AGENT, GRANOT_TEST_MESSAGE, isSearchableGranotJob, isGranotSessionPilot, readGranotSessionContext } from "../../components/outreach-desk/lib/granot-session-pilot";
import { outreachKeys } from "../../lib/query/salesOutreach";
import { SYNTHETIC_AS_OF, syntheticDetail, syntheticQueueRows } from "./fixtures/synthetic";

test("queue and attention rows expose only the supplied priority and copyable contact values", () => {
  const row = { ...syntheticQueueRows()[0]!, priority_raw: "0", job_pending: false, job_no: "P5550001" };
  for (const candidate of [
    row, { ...row, job_pending: true }, { ...row, job_no: null }, { ...row, phone: null, priority_raw: null },
    { ...row, job_no: " ", phone: " " }, { ...row, phone: "Pending" },
  ]) {
    const common = { row: candidate, asOf: SYNTHETIC_AS_OF, relativeNow: SYNTHETIC_AS_OF, selected: false, onSelect() {} };
    for (const element of [createElement(QueueRow, { ...common, onMove() {} }), createElement(AttentionRow, common)]) {
      const html = renderToStaticMarkup(element);
      assert.match(html, /Copy job #/);
      assert.doesNotMatch(html, /Open in Granot|Attempting auth fix/);
      assert.equal(html.includes('disabled=""'), candidate.job_pending || !candidate.job_no?.trim());
      assert.equal(html.includes("Copy phone"), candidate.phone === row.phone);
      assert.ok(html.includes(candidate.priority_raw === null ? "Priority unknown" : "Priority 0"));
      if (candidate.job_pending) assert.doesNotMatch(html, /P5550001/);
    }
  }
});

test("the default card and Activity show unconfirmed priority zero and keep embedded history free of duplicate actions", () => {
  const client = new QueryClient();
  const detail = syntheticDetail({ subjectId: syntheticQueueRows()[0]!.subject_id, role: "rep" })!;
  detail.priority = { ...detail.priority, raw: "0", uncertain: true };
  client.setQueryData(outreachKeys.detail(detail.subject.subject_id), detail);
  const panel = createElement(QueryClientProvider, { client }, createElement(LeadPanel, {
    subjectId: detail.subject.subject_id, commands: [], reps: null, onRevoked() {},
  }));
  for (const element of [panel, createElement(History, { detail })]) {
    const header = renderToStaticMarkup(element).split("</header>")[0]!;
    assert.match(header, /Priority 0 · Unconfirmed/);
    assert.match(header, />Copy phone</);
    assert.match(header, />Copy job #</);
  }
  assert.doesNotMatch(renderToStaticMarkup(createElement(History, { detail, embedded: true })), /data-copy/);
  client.clear();
});

test("the side panel retains Copy job # and hides Granot for every Desk role", () => {
  for (const role of ["rep", "owner", "manager"] as const) {
    for (const available of [true, false]) {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const detail = syntheticDetail({ subjectId: syntheticQueueRows()[0]!.subject_id, role })!;
      client.setQueryData(outreachKeys.detail(detail.subject.subject_id), { ...detail, granot_link_available: available });
      const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(LeadPanel, { subjectId: detail.subject.subject_id, commands: [], reps: null, onRevoked() {} })));
      assert.match(html, /Copy job #/);
      assert.doesNotMatch(html, /Open in Granot|Attempting auth fix/);
      assert.match(html, /Copy phone/);
      client.clear();
    }
  }
});

test("the pilot uses no persistent browser storage or direct Granot search POST", () => {
  const source = readFileSync('components/outreach-desk/views/granot-link-button.tsx', 'utf8');
  const session = readFileSync('components/outreach-desk/views/granot-session-pilot.tsx', 'utf8');
  assert.doesNotMatch(source + session, /localStorage|sessionStorage|console\.|QSEARCH|name="VALUE"/);
  assert.match(source, /granot-session-link/);
});

const context = "11111111-2222-3333-4444-555555555555";
test("session parsing accepts only the Granot job/menu forms, without extra parameters", () => {
  for (const query of [`mpcharge~chargeswc~${context}`, `mv~mainmenuwc~${context}~LOGIN`]) {
    assert.equal(readGranotSessionContext(`https://eagle.hellomoving.com/wc.dll?${query}`), context);
  }
  for (const url of [
    `http://eagle.hellomoving.com/wc.dll?mpcharge~chargeswc~${context}`,
    `https://eagle.hellomoving.com.evil.invalid/wc.dll?mpcharge~chargeswc~${context}`,
    `https://name:password@eagle.hellomoving.com/wc.dll?mpcharge~chargeswc~${context}`,
    `https://eagle.hellomoving.com/wc.dll?mpcharge~chargeswc~${context}&other=x`,
    `https://eagle.hellomoving.com/wc.dll?mpcharge~chargeswc~${context}#extra`,
    `https://eagle.hellomoving.com/wc.dll?mpcharge~updagentwc~${context}`,
    "https://eagle.hellomoving.com/vantage/admin.htm", "not a URL",
  ]) assert.equal(readGranotSessionContext(url), null);
});

test("the pilot belongs only to Josh's signed-in Rep identity", () => {
  assert.equal(isGranotSessionPilot({ role: "rep", agentId: GRANOT_SESSION_PILOT_AGENT }), true);
  const pilot = (props: Parameters<typeof GranotSessionPilot>[0]) => createElement(GranotSessionPilot, props);
  for (const viewer of [{ role: "owner", agentId: GRANOT_SESSION_PILOT_AGENT }, { role: "manager", agentId: GRANOT_SESSION_PILOT_AGENT }, { role: "rep", agentId: "another-agent" }]) {
    assert.equal(isGranotSessionPilot(viewer), false);
    const html = renderToStaticMarkup(pilot({ viewer, children: createElement(GranotLinkButton, { subjectId: "subject", jobNo: "P5550001" }) }));
    assert.doesNotMatch(html, /Granot account test|Use my Granot session|<form/);
    assert.match(html, /Attempting auth fix\./);
  }
  const html = renderToStaticMarkup(pilot({ viewer: { role: "rep", agentId: GRANOT_SESSION_PILOT_AGENT }, children: createElement("span", null, "desk") }));
  assert.match(html, /Use my Granot session/);
  assert.ok(html.includes(GRANOT_TEST_MESSAGE));
});

test("the former pilot's row and side panel hide Granot without exposing his session in markup", () => {
  const row = { ...syntheticQueueRows()[0]!, job_pending: false, job_no: "P5550001" };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const detail = syntheticDetail({ subjectId: row.subject_id, role: "rep" })!;
  client.setQueryData(outreachKeys.detail(row.subject_id), { ...detail, subject: { ...detail.subject, job_no: row.job_no } });
  const elements = [createElement(QueueRow, { row, asOf: SYNTHETIC_AS_OF, relativeNow: SYNTHETIC_AS_OF, selected: false, onSelect() {}, onMove() {} }), createElement(QueryClientProvider, { client }, createElement(LeadPanel, { subjectId: row.subject_id, commands: [], reps: null, onRevoked() {} }))];
  for (const element of elements) {
    const html = renderToStaticMarkup(createElement(GranotSessionContext, { value: { context } }, element));
    assert.match(html, /Copy job #/);
    assert.doesNotMatch(html, /Open in Granot|Your Granot username/);
    assert.doesNotMatch(html, /<form/);
    assert.equal(html.includes(context), false);
    assert.doesNotMatch(html, /Attempting auth fix|disabled=""/);
  }
  client.clear();
  assert.equal(isSearchableGranotJob("P-not-a-job"), false);
  assert.equal(isSearchableGranotJob("P5550001"), true);
});
