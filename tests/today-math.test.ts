import assert from "node:assert/strict";
import test from "node:test";
import type { OverviewReportResponse } from "../lib/api/admin";
import type { MoneySpendRepRow, MoneySpendSourceRow } from "../lib/api/money";
import { fallbackTable, perUnit, rateText, repCostCells, sourceTotals } from "../components/today/money-math";
const overview = {
  generated_at: "2026-10-05T12:00:00.000Z",
  all_time: {
    totals: {},
    lead_cost: {
      total: 50_000,
      by_source_company: [{ source_company: "top10", source_company_label: "Top10 Forms", lead_count: 100, total_lead_cost: 20_000, unresolved_cpl_count: 2 }],
    },
    top_agents: [],
  },
  last_7_days: {
    period: { from: "a", to: "b" },
    totals: {},
    by_source_company: [],
    lead_cost: {
      total: 1_840,
      by_source_company: [
        { source_company: "top10", source_company_label: "Top10 Forms", lead_count: 9, total_lead_cost: 1_845, unresolved_cpl_count: 0 },
        { source_company: "tbm", source_company_label: "TBM Forms", lead_count: 3, total_lead_cost: 0, unresolved_cpl_count: 3 },
      ],
    },
    top_agents: [],
  },
} as unknown as OverviewReportResponse;

test("fallbackTable: rows from lead_cost, totals use lead_cost.total, unpriced is summed", () => {
  const week = fallbackTable(overview, "last_7_days");
  assert.equal(week?.rows.length, 2);
  assert.deepEqual(week?.rows[1], { key: "tbm", label: "TBM Forms", leads: 3, spend: 0, unpriced: 3 });
  assert.deepEqual(week?.total, { leads: 12, spend: 1_840, unpriced: 3 });
  const all = fallbackTable(overview, "all_time");
  assert.deepEqual(all?.total, { leads: 100, spend: 50_000, unpriced: 2 });
  assert.equal(fallbackTable(undefined, "all_time"), null);
  assert.equal(fallbackTable({ ...overview, last_7_days: null }, "last_7_days"), null);
});

test("money math: per-unit never divides by zero; totals sum the source rows", () => {
  assert.equal(perUnit(100, 0), null);
  assert.equal(perUnit(null, 4), null);
  assert.equal(perUnit(100, 4), 25);
  const rows: MoneySpendSourceRow[] = [
    { source_company: "a", source_company_label: "A", leads: 14, duplicates: 2, bad_calls: 0, rate_label: "$205.00", spend: 2_870, booked: 1, cost_per_booked: 2_870, unpriced: 0 },
    { source_company: "b", source_company_label: "B", leads: 3, duplicates: 0, bad_calls: 0, rate_label: null, spend: 0, booked: 0, cost_per_booked: null, unpriced: 3 },
  ];
  assert.deepEqual(sourceTotals(rows), { leads: 17, duplicates: 2, spend: 2_870, booked: 1, unpriced: 3, costPerBooked: 2_870 });
  assert.equal(rateText(rows[0], "missing"), "$205.00");
  assert.equal(rateText(rows[1], "missing"), "missing");
  assert.equal(rateText({ rate_label: null, unpriced: 0 }, "missing"), "—");
});

test("rep cost cells: missing compensation is missing, never $0", () => {
  const base: MoneySpendRepRow = { agent_id: "1", agent_name: "Alex", leads_received: 12, calls: 64, booked: 1, rep_cost: 240, cost_per_lead: null, cost_per_booked: null, compensation_missing: false };
  assert.deepEqual(repCostCells(base), { cost: 240, perLead: 20, perBooked: 240, missing: false });
  assert.deepEqual(repCostCells({ ...base, compensation_missing: true, rep_cost: null }), { cost: null, perLead: null, perBooked: null, missing: true });
  assert.equal(repCostCells({ ...base, booked: 0 }).perBooked, null);
});
