import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MoneyFallback, MoneyLive } from "../components/today/money-tab";
import { PulseView, type PulseViewProps } from "../components/today/pulse-view";
import { pulseDelta } from "../components/today/pulse-model";
import { InterimTab, TodayChrome, todaySubtitle, todayWindow } from "../components/today/today-page";
import { LeadSpendCounts } from "../components/daily/lead-spend-panel";
import { SECONDARY_SCORECARDS } from "../lib/insights/scorecards";
import type { OverviewReportResponse } from "../lib/api/admin";
import type { MoneySpendResponse } from "../lib/api/money";
import type { SalesOutreachTeamDto } from "../lib/api/salesOutreach";
import type { TodaySummary } from "../lib/api/todaySummary";

// 2:41 PM New York, Monday Oct 5, 2026.
const NOW = Date.parse("2026-10-05T18:41:00.000Z");

test("server-owned bad-call counts are visible separately from billable leads and free duplicates", () => {
  const markup = renderToStaticMarkup(createElement(LeadSpendCounts, { leads: { today: 14, yesterday_by_now: 9, duplicates_today: 2, bad_calls_today: 3, unpriced_today: 0 } }));
  assert.match(markup, /14 billable leads today/);
  assert.match(markup, /2 duplicates \(free\)/);
  assert.match(markup, /3 Bad Call Leads \(free\)/);
  const badCalls = SECONDARY_SCORECARDS.find((card) => card.key === "bad_calls");
  assert.equal(badCalls?.label, "Bad Call Leads");
  assert.equal(badCalls?.definitionKey, "bad_calls");
  assert.match(badCalls?.fallback ?? "", /classified as bad by the server/);
});

const overview = {
  generated_at: "2026-10-05T12:00:00.000Z",
  all_time: { totals: {}, lead_cost: { total: 50_000, by_source_company: [] }, top_agents: [] },
  last_7_days: {
    period: { from: "a", to: "b" },
    totals: {},
    by_source_company: [],
    lead_cost: {
      total: 1_845,
      by_source_company: [
        { source_company: "top10", source_company_label: "Top10 Forms", lead_count: 9, total_lead_cost: 1_845, unresolved_cpl_count: 0 },
        { source_company: "tbm", source_company_label: "TBM Forms", lead_count: 3, total_lead_cost: 0, unresolved_cpl_count: 3 },
      ],
    },
    top_agents: [],
  },
} as unknown as OverviewReportResponse;

test("Money fallback: waiting notice, Overview lead cost table, unpriced warning, by-rep note", () => {
  const markup = withQuery(createElement(MoneyFallback, { overview, loading: false, range: "last_7_days", onRange: () => undefined }));
  assert.match(markup, /Money is waiting on the server/);
  assert.match(markup, /Lead spend per day and rep cost per lead need the Money endpoint/);
  assert.match(markup, /Last 7 days/);
  assert.match(markup, /All time/);
  assert.match(markup, /Top10 Forms/);
  assert.match(markup, /\$1,845/);
  // Setup (doc 19): the unpriced link opens Setup → Lead costs; the Registry route is now a permanent redirect.
  assert.match(markup, /href="\/setup\/lead-costs"/);
  assert.match(markup, /Needs rep compensation \(server work\)/);
});

test("Money live: header cards, source table with missing rate, rep table with missing compensation", () => {
  const data: MoneySpendResponse = {
    range: "today",
    generated_at: "2026-10-05T18:41:00.000Z",
    totals: { leads: 17, duplicates: 2, bad_calls: 0, lead_spend: 5_120, cost_per_lead: 125, cost_per_booked_lead: 1_280, rep_cost_per_lead: 38, unpriced: 3 },
    by_source_company: [
      { source_company: "top10", source_company_label: "Top10 Forms", leads: 14, duplicates: 2, bad_calls: 0, rate_label: "$205.00", spend: 2_870, booked: 1, cost_per_booked: 2_870, unpriced: 0 },
      { source_company: "paid", source_company_label: "Paid Overflow", leads: 3, duplicates: 0, bad_calls: 0, rate_label: null, spend: 0, booked: 0, cost_per_booked: null, unpriced: 3 },
    ],
    by_rep: [
      { agent_id: "a1", agent_name: "Alex", leads_received: 12, calls: 64, booked: 1, rep_cost: 240, cost_per_lead: 20, cost_per_booked: 240, compensation_missing: false },
      { agent_id: "a2", agent_name: "Jamie", leads_received: 9, calls: 108, booked: 2, rep_cost: null, cost_per_lead: null, cost_per_booked: null, compensation_missing: true },
    ],
  };
  const markup = withQuery(createElement(MoneyLive, { data }));
  assert.match(markup, /Lead spend/);
  assert.match(markup, /\$5,120/);
  assert.match(markup, /Cost \/ booked lead/);
  assert.match(markup, /Rep cost \/ lead/);
  assert.match(markup, /\$205\.00/);
  assert.match(markup, />missing</);
  assert.match(markup, /no rate/);
  assert.match(markup, /Missing is not zero/);
});


function withQuery(node: ReturnType<typeof createElement>): string {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderToStaticMarkup(createElement(QueryClientProvider, { client: queryClient }, node));
}

const metric = (value: number | null) => ({ value, unknown_reason: null });
type GoalRow = NonNullable<SalesOutreachTeamDto["daily_call_goals"]>[number];
function rep(agent_id: string, agent_name: string, over: Partial<GoalRow> = {}): GoalRow {
  return {
    agent_id, agent_name, goal_state: "goal", goal: 100, goal_label: null, actual_confirmed: 50, goal_reached: false, progress: 0.5,
    goal_provenance: { source: "configuration", basis: "work_schedule", configuration_version: null, roster_version: null, scheduled_working_day: true },
    ...over,
  } as unknown as GoalRow;
}
function team(day: string, rows: GoalRow[], goals: { atGoal?: [number, number, number]; calls?: [number | null, number] } = {}): SalesOutreachTeamDto {
  return {
    business_day: day, is_today: true, goal_metrics_enabled: true,
    goals: {
      outbound_calls: { actual: goals.calls?.[0] ?? null, goal: goals.calls?.[1] ?? 0, progress: null, incomplete: false, pending_agent_ids: [], unknown_reason: null },
      reps_at_goal: { count: goals.atGoal?.[0] ?? 0, of: goals.atGoal?.[1] ?? 0, pending: goals.atGoal?.[2] ?? 0 },
    },
    daily_call_goals: rows,
    distinct_overdue_leads: metric(4),
    unassigned: { count: 6, overdue: metric(1) },
  } as unknown as SalesOutreachTeamDto;
}

const pair = (today: number, yesterday: number | null) => ({ today, yesterday_same_time: yesterday });
const summary: TodaySummary = {
  as_of: "2026-10-05T18:41:00.000Z",
  time_zone: "America/New_York",
  day: "2026-10-05",
  comparison_as_of: "2026-10-04T18:41:00.000Z",
  observed_at: "2026-10-05T18:41:00.000Z",
  totals: { status: "ok", leads: pair(148, 124), bookings: pair(12, 9), cancellations: pair(2, 3), texts: pair(0, 0) },
  spend: { status: "ok", today_cents: 176_400, yesterday_same_time_cents: 157_500, unpriced_today: 2, unmapped_today: 0 },
  sources: { status: "ok", rows: [
    { key: "top10_leads", label: "10Best", leads: 36, booked: 3, spend_cents: 54_000, unpriced: 0, unmapped: 0 },
    { key: "vantage_movers", label: "Vantage Movers", leads: 28, booked: 2, spend_cents: 0, unpriced: 0, unmapped: 0 },
    { key: "unknown", label: "Unknown source", leads: 2, booked: 0, spend_cents: 0, unpriced: 2, unmapped: 0 },
    { key: "no_lead", label: "No lead (booked directly)", leads: 0, booked: 1, spend_cents: 0, unpriced: 0, unmapped: 0 },
  ] },
  rep_bookings: { status: "ok", rows: [{ agent_id: "a1", agent_name: "Maya Torres", bookings: 5 }] },
  callbacks_due: { status: "ok", count: 9 },
};

const teamToday = team("2026-10-05", [
  rep("a1", "Maya Torres", { actual_confirmed: 106, goal_reached: true }),
  rep("a2", "Eli Brooks", { actual_confirmed: 88 }),
  rep("a3", "Ava Off", { goal_state: "no_goal_today", goal: null, actual_confirmed: 0, goal_provenance: { source: "configuration", basis: "not_scheduled", configuration_version: null, roster_version: null, scheduled_working_day: false } } as Partial<GoalRow>),
  rep("a4", "Noel Goal", { goal_state: "no_goal_today", goal: null, goal_provenance: { source: "configuration", basis: "default_goal", configuration_version: null, roster_version: null, scheduled_working_day: true } } as Partial<GoalRow>),
  rep("a5", "Una Known", { actual_confirmed: null }),
], { calls: [338, 400] });
const teamYesterday = team("2026-10-04", [rep("a1", "Maya Torres", { actual_confirmed: 114, goal_reached: true }), rep("a2", "Eli Brooks", { actual_confirmed: 104, goal_reached: true })], { atGoal: [3, 4, 0] });

function pulse(props: Partial<PulseViewProps> = {}): string {
  return withQuery(createElement(PulseView, { summary, toFinish: 3, teamToday, teamYesterday, ...props }));
}

const text = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

test("Pulse totals: values, comparisons and tones by direction; spend is neutral; to-finish has no comparison", () => {
  const markup = pulse();
  const rows: Array<[string, RegExp, string | null]> = [
    ["leads", /Leads 148 \+19%/, "good"],
    ["bookings", /Bookings 12 \+33%/, "good"],
    ["cancellations", /Cancels 2 −33%/, "good"],
    ["texts", /Texts 0 —/, "flat"],
    ["spend", /Spend today \$1,764 \+12% 2 unpriced leads/, "flat"],
    ["toFinish", /Bookings to finish 3$/, null],
  ];
  for (const [key, pattern, tone] of rows) {
    const tile = markup.match(new RegExp(`data-tile="${key}"[\\s\\S]*?(?=data-tile=|</section>)`))?.[0] ?? "";
    assert.match(text(`<x ${tile}`).trim() + (key === "toFinish" ? "" : ""), pattern, key);
    if (tone) assert.match(tile, new RegExp(`tp-delta--${tone}`), `${key} tone`);
    else assert.doesNotMatch(tile, /tp-delta/, `${key} has no comparison`);
  }
  assert.match(markup, /href="\/intakes"/);
});

test("comparison chip: missing history, a zero baseline, no change, and the direction that is good", () => {
  const cases: Array<[number | null, number | null, "more_is_good" | "less_is_good" | "neutral", string | null, string | null]> = [
    [5, null, "more_is_good", "Unavailable", "flat"],
    [5, 0, "more_is_good", "New", "good"],
    [2, 0, "less_is_good", "New", "bad"],
    [0, 0, "more_is_good", "—", "flat"],
    [10, 10, "more_is_good", "0%", "flat"],
    [8, 10, "more_is_good", "−20%", "bad"],
    [8, 10, "less_is_good", "−20%", "good"],
    [12, 10, "neutral", "+20%", "flat"],
    [null, 10, "more_is_good", null, null],
  ];
  for (const [today, yesterday, polarity, label, tone] of cases) {
    const chip = pulseDelta(today, yesterday, polarity);
    assert.equal(chip?.label ?? null, label, `${today} vs ${yesterday} ${polarity}`);
    assert.equal(chip?.tone ?? null, tone, `${today} vs ${yesterday} ${polarity} tone`);
  }
});

test("Pulse states: loading, a failed summary, an unavailable section and a failed to-finish read never become numbers", () => {
  const cases: Array<{ name: string; props: Partial<PulseViewProps>; expect: RegExp[]; reject?: RegExp[] }> = [
    { name: "loading", props: { summary: undefined, toFinish: undefined, teamToday: undefined, teamYesterday: undefined }, expect: [/Leads …/, /Bookings to finish …/, /Unassigned/] },
    { name: "summary failed", props: { summary: undefined, summaryError: new Error("Today's summary could not load (503).") }, expect: [/Leads Unavailable/, /Spend today Unavailable/, /Source companies could not load/, /Callbacks due/], reject: [/\$1,764/] },
    { name: "totals unavailable", props: { summary: { ...summary, totals: { status: "unavailable", leads: null, bookings: null, cancellations: null, texts: null } } }, expect: [/Leads Unavailable/, /Spend today \$1,764/] },
    { name: "no history yesterday", props: { summary: { ...summary, totals: { ...summary.totals, leads: pair(148, null) } } }, expect: [/Leads 148 Unavailable/] },
    { name: "to finish failed", props: { toFinish: undefined, toFinishError: new Error("x") }, expect: [/Bookings to finish Unavailable/] },
    { name: "callbacks unavailable", props: { summary: { ...summary, callbacks_due: { status: "unavailable", count: null } } }, expect: [/Unavailable Callbacks due/] },
  ];
  for (const { name, props, expect, reject = [] } of cases) {
    const markup = text(pulse(props));
    for (const pattern of expect) assert.match(markup, pattern, name);
    for (const pattern of reject) assert.doesNotMatch(markup, pattern, name);
  }
});

test("Pulse Desk row, Sales reps and Source companies: goal marks, off / no goal / unknown, booked, buckets, free vs unpriced", () => {
  const markup = pulse();
  const plain = text(markup);
  assert.match(plain, /Outreach Desk 6 Unassigned 4 Overdue 9 Callbacks due Open Desk/);
  const row = (id: string) => text(markup.match(new RegExp(`data-agent="${id}"[\\s\\S]*?</tr>`))?.[0] ?? "");
  assert.match(row("a1"), /Maya Torres 114 \/ 100 106 \/ 100 5/);
  assert.equal((markup.match(new RegExp(`data-agent="a1"[\\s\\S]*?</tr>`))?.[0].match(/tp-yes/g) ?? []).length, 2, "both days met");
  assert.match(row("a2"), /Eli Brooks 104 \/ 100 88 \/ 100 0/);
  assert.match(row("a3"), /Ava Off — Off 0/);
  assert.match(row("a4"), /Noel Goal — No goal 0/);
  assert.match(row("a5"), /Una Known — Unknown 0/);
  assert.match(plain, /Yesterday 3 of 4 hit goal/);
  assert.match(plain, /Today 338 \/ 400 calls/);
  assert.match(markup, /id="sales-reps"/);

  const source = (key: string) => text(markup.match(new RegExp(`data-source="${key}"[\\s\\S]*?</tr>`))?.[0] ?? "");
  assert.match(source("top10_leads"), /36 3 \$540$/);
  assert.match(source("vantage_movers"), /28 2 \$0$/, "free reads $0 with no unpriced note");
  assert.match(source("unknown"), /Unknown source 2 0 \$0 2 unpriced/);
  assert.match(source("no_lead"), /No lead \(booked directly\) 0 1 \$0/);
  assert.doesNotMatch(plain, /trend|chart/i);

  const withUnknown = pulse({ summary: { ...summary, rep_bookings: { status: "ok", rows: [...summary.rep_bookings.rows, { agent_id: "unknown", agent_name: "Unknown rep", bookings: 1 }, { agent_id: "a9", agent_name: "Off Roster", bookings: 2 }] } } });
  assert.match(text(withUnknown.match(/data-agent="unknown"[\s\S]*?<\/tr>/)?.[0] ?? ""), /Unknown rep — — 1/, "a booking with no identified rep keeps its own row");
  assert.match(text(withUnknown.match(/data-agent="a9"[\s\S]*?<\/tr>/)?.[0] ?? ""), /Off Roster — — 2/, "a rep on neither roster who booked today is listed");

  const unavailableBookings = text(pulse({ summary: { ...summary, rep_bookings: { status: "unavailable", rows: [] } } }));
  assert.match(unavailableBookings, /Maya Torres 114 \/ 100 106 \/ 100 —/);
});

test("Today chrome: Owner tabs and each tab's window; Manager gets no strip; New York clock", () => {
  const owner = renderToStaticMarkup(createElement(TodayChrome, { role: "owner", tab: "pulse", nowMs: NOW, windowText: todayWindow("pulse", NOW) }));
  assert.match(owner, /Pulse[\s\S]*Finance[\s\S]*Systems[\s\S]*Websites/);
  assert.doesNotMatch(owner, />Operations</);
  assert.match(owner, /Compared with yesterday at 2:41 PM/);
  assert.equal(todaySubtitle(NOW), "Monday, Oct 5 · 2:41 PM ET");
  assert.equal(todaySubtitle(undefined), "New York");
  assert.equal(todayWindow("systems", NOW), "System status · 2:41 PM");
  assert.equal(todayWindow("websites", NOW), "Today through 2:41 PM");
  assert.equal(todayWindow("finance", NOW), null);
  const manager = renderToStaticMarkup(createElement(TodayChrome, { role: "manager", tab: "operations", nowMs: NOW }));
  assert.doesNotMatch(manager, /role="tablist"/);
  assert.match(renderToStaticMarkup(createElement(InterimTab, { tab: "systems" })), /href="\/systems"/);
});
