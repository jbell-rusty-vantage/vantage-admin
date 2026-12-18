import { shiftPerformanceDate } from "../../../components/outreach-desk/lib/performance";
import { salesOutreachPerformanceSchema } from "../../../lib/api/salesOutreach";

export function syntheticPerformance(start: string) {
  return salesOutreachPerformanceSchema.parse({
    week: { start, end_exclusive: shiftPerformanceDate(start, 7), through: start === "2026-09-28" ? "2026-10-01" : shiftPerformanceDate(start, 6), timezone: "America/New_York" },
    as_of: "2026-10-01T16:00:00.000Z", earliest_reliable_dates: { calls: "2026-09-01", text_volume: "2026-09-14", text_requirements: "2026-09-28" },
    channel_freshness: { calls: "2026-10-01T15:58:00.000Z", texts: "2026-10-01T15:55:00.000Z" }, provisional: { calls: false, texts: true },
    rows: ["Alex Morgan", "Jamie Park"].map((name, i) => ({ agent_id: `6650a1b2c3d4e5f60718000${i+1}`, name, historical_membership_state: "active", calls: { rank: i+1, weekly_volume: i ? 300 : 486, met_days: i ? 2 : 3, eligible_days: 3, pending_days: 0, completion_rate: i ? 2/3 : 1, provisional: false }, texts: { rank: 2-i, weekly_volume: i ? 80 : 62, on_time_required: i ? 18 : 12, resolved_due_required: 20, pending_requirements: 2, completion_rate: i ? .9 : .6, provisional: true },
      days: Array.from({ length: 7 }, (_, day) => ({ business_date: shiftPerformanceDate(start, day), future: start === "2026-09-28" && day > 3, calls: { actual: day > 3 ? start === "2026-09-28" ? null : 0 : day === 3 ? 62 : i ? [100, 100, 38][day] : [200, 124, 100][day], goal: day > 3 || start !== "2026-09-28" && day === 3 ? 0 : 100, state: day > 3 ? start === "2026-09-28" ? "upcoming" : "no_goal" : day === 3 ? start === "2026-09-28" ? "in_progress" : "no_goal" : i && day === 2 ? "not_met" : "met", coverage: "complete" }, texts: { sent: 12, on_time_required: 4, resolved_due_required: 4, applicable_required: 6, pending: 2, state: start === "2026-09-28" && day === 3 ? "in_progress" : "pending_data", coverage: "partial" } })) })), unassigned: { required_text_counts: 3 },
  });
}
