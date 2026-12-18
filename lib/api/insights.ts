/**
 * Outreach Desk allocation and daily lead spend. The types mirror the server's
 * `src/services/insights/types.ts`; change both together.
 *
 * Money is dollars. Rates are fractions (0.134 = 13.4 %). Day keys are New York business dates `YYYY-MM-DD`;
 * ranges are half-open `[start, end_exclusive)`. Lead costs are read live from Setup › Lead sources on every
 * request, so a changed lead cost shows on the next read.
 */
import type { ApiResponse } from "./types";

export const INSIGHTS_PERIOD_PRESETS = [
  "today",
  "yesterday",
  "this_week",
  "last_week",
  "this_month",
  "last_month",
  "last_30",
  "last_90",
  "quarter_to_date",
  "year_to_date",
  "custom",
] as const;
export type InsightsPeriodPreset = (typeof INSIGHTS_PERIOD_PRESETS)[number];

export const INSIGHTS_COMPARE_MODES = ["previous", "last_year", "none"] as const;
export type InsightsCompareMode = (typeof INSIGHTS_COMPARE_MODES)[number];

export type InsightsBucket = "day" | "week";

export type InsightsRange = {
  start: string;
  end_exclusive: string;
  /** Inclusive last day, for display. */
  end: string;
  days: number;
  /** Owner words: "Sep 5 – Oct 4, 2026". */
  label: string;
};

export type InsightsPeriod = InsightsRange & {
  preset: InsightsPeriodPreset;
  bucket: InsightsBucket;
  /** True when the range includes today, so its numbers are still moving. */
  includes_today: boolean;
};

export type InsightsComparison = InsightsRange & {
  mode: Exclude<InsightsCompareMode, "none">;
  /** `partial` when the comparison starts before the first recorded lead; `none` when it has no data at all. */
  coverage: "full" | "partial" | "none";
};

export type InsightsAllocationFeedCell = {
  source_company: string;
  source_company_label: string;
  feed_key: string;
  feed_label: string;
  leads: number;
  spend: number;
  cpl: number | null;
};

export type InsightsAllocationRep = {
  agent_id: string | null;
  agent_name: string;
  active: boolean | null;
  leads: number;
  duplicates: number;
  bad_calls: number;
  spend: number;
  share_of_spend: number | null;
  booked: number;
  cost_per_booked: number | null;
  average_cpl: number | null;
  comparison_spend: number | null;
  by_company: Array<{ source_company: string; source_company_label: string; leads: number; spend: number }>;
  by_feed: InsightsAllocationFeedCell[];
};

export type InsightsAllocationReport = {
  generated_at: string;
  period: InsightsPeriod;
  comparison: InsightsComparison | null;
  totals: { leads: number; duplicates: number; bad_calls: number; spend: number; assigned_spend: number; unassigned_spend: number; unpriced_leads: number };
  companies: Array<{ key: string; label: string; spend: number }>;
  reps: InsightsAllocationRep[];
};

export type InsightsLeadSpendDay = {
  generated_at: string;
  today: string;
  /** New York hour now (0–23). */
  now_hour: number;
  spend: { today: number; yesterday: number; yesterday_by_now: number; day_before: number; day_before_by_now: number };
  leads: { today: number; yesterday_by_now: number; duplicates_today: number; bad_calls_today: number; unpriced_today: number };
  /** Cumulative-ready hourly spend for today and yesterday (24 entries each). */
  hourly: { today: number[]; yesterday: number[] };
  by_company: Array<{ key: string; label: string; leads: number; spend: number; cpl_label: string | null }>;
};

export const INSIGHTS_ALLOCATION_PATH = "api/v1/admin/insights/allocation-cost";
export const DAILY_LEAD_SPEND_PATH = "api/v1/admin/daily-operations/lead-spend";

export type InsightsQuery = {
  period: InsightsPeriodPreset;
  compare: InsightsCompareMode;
  /** Inclusive `YYYY-MM-DD`, custom only. */
  from?: string;
  /** Inclusive `YYYY-MM-DD`, custom only. */
  to?: string;
};

export function insightsSearchParams(query: InsightsQuery): URLSearchParams {
  const params = new URLSearchParams();
  params.set("period", query.period);
  params.set("compare", query.compare);
  if (query.period === "custom") {
    if (query.from) params.set("from", query.from);
    if (query.to) params.set("to", query.to);
  }
  return params;
}

export class InsightsRequestError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "InsightsRequestError";
    this.status = status;
  }
}

async function getJson<T>(path: string, params?: URLSearchParams, signal?: AbortSignal): Promise<T> {
  const query = params?.toString();
  const response = await fetch(`/api/proxy/${path}${query ? `?${query}` : ""}`, { credentials: "include", signal });
  let payload: ApiResponse<T> | undefined;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    payload = undefined;
  }
  if (!response.ok || !payload || !payload.ok) {
    const raw = payload && !payload.ok ? payload.error?.trim() : "";
    const message = !raw || raw.startsWith("<!DOCTYPE") || raw.startsWith("<html") ? `Request failed (${response.status}).` : raw;
    throw new InsightsRequestError(message, response.status);
  }
  return payload.data;
}

/** Owner only: each rep's allocated lead cost (leads received × live lead cost), split by source and feed. */
export function fetchInsightsAllocation(query: Pick<InsightsQuery, "period" | "compare" | "from" | "to">): Promise<InsightsAllocationReport> {
  return getJson(INSIGHTS_ALLOCATION_PATH, insightsSearchParams(query));
}

/** Owner only: today's lead spend so far, live (Today › Operations). */
export function fetchDailyLeadSpend(signal?: AbortSignal): Promise<InsightsLeadSpendDay> {
  return getJson(DAILY_LEAD_SPEND_PATH, undefined, signal);
}

/** Optional Daily Operations display cache; the Pulse keeps its existing uncached read. */
export function fetchDailyLeadSpendSummary(signal?: AbortSignal): Promise<InsightsLeadSpendDay> {
  return getJson("api/v1/admin/daily-operations/lead-spend-summary", undefined, signal);
}
