/**
 * Owner Today › Pulse summary (Today T1): `GET /api/v1/admin/today/summary` on the main API, Owner only.
 *
 * Totals and comparisons the other reads cannot give: today versus yesterday at the same New York time, spend in
 * cents, Source Company rows, bookings entered today per rep and callbacks due. Each section carries its own
 * `status`; an unavailable section or a missing comparison is shown as such, never as 0.
 */
import { z } from "zod";
import type { ApiResponse } from "./types";

export const TODAY_SUMMARY_PATH = "api/v1/admin/today/summary";

const status = z.enum(["ok", "unavailable"]);
const count = z.number().int().nonnegative();
const pair = z.object({ today: count, yesterday_same_time: count.nullable() }).nullable();

export const todaySummarySchema = z.object({
  as_of: z.string(),
  time_zone: z.string(),
  day: z.string(),
  comparison_as_of: z.string(),
  observed_at: z.string(),
  totals: z.object({ status, leads: pair, bookings: pair, cancellations: pair, texts: pair }),
  spend: z.object({
    status,
    today_cents: count.nullable(),
    yesterday_same_time_cents: count.nullable(),
    unpriced_today: count.nullable(),
    unmapped_today: count.nullable(),
  }),
  sources: z.object({
    status,
    rows: z.array(z.object({ key: z.string(), label: z.string(), leads: count, booked: count, spend_cents: count, unpriced: count, unmapped: count })).max(200),
  }),
  rep_bookings: z.object({
    status,
    rows: z.array(z.object({ agent_id: z.string(), agent_name: z.string(), bookings: count })).max(200),
  }),
  callbacks_due: z.object({ status, count: count.nullable() }),
});

export type TodaySummary = z.infer<typeof todaySummarySchema>;
/** The `rep_bookings` row for bookings with no identified rep. */
export const TODAY_UNKNOWN_REP_ID = "unknown";
export type TodayTotalPair = NonNullable<TodaySummary["totals"]["leads"]>;

export class TodaySummaryError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "TodaySummaryError";
    this.status = status;
  }
}

export async function fetchTodaySummary(signal?: AbortSignal): Promise<TodaySummary> {
  const response = await fetch(`/api/proxy/${TODAY_SUMMARY_PATH}`, { credentials: "include", signal });
  let payload: ApiResponse<unknown> | undefined;
  try {
    payload = (await response.json()) as ApiResponse<unknown>;
  } catch {
    payload = undefined;
  }
  if (!response.ok || !payload || !payload.ok) {
    throw new TodaySummaryError(`Today's summary could not load (${response.status}).`, response.status);
  }
  const parsed = todaySummarySchema.safeParse(payload.data);
  if (!parsed.success) throw new TodaySummaryError("Today's summary had an unexpected shape.", 502);
  return parsed.data;
}
