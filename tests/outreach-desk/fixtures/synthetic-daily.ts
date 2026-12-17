import type { DailyOperationsHourlyBucket, DailyOperationsSnapshot } from "@/lib/api/dailyOperations";
import { SYNTHETIC_AS_OF, SYNTHETIC_BUSINESS_DAY } from "./synthetic";

type HourlyTotals = { leads: number; bookings: number; cancellations: number; messages: number };

/** Spreads whole-day totals over business hours (8 AM–`lastHour`), front-loaded like a real day, summing exactly. */
function syntheticHourly(totals: HourlyTotals, lastHour: number): DailyOperationsHourlyBucket[] {
  const hours = Array.from({ length: lastHour - 7 }, (_, index) => 8 + index);
  const weights = hours.map((hour) => 1 + Math.max(0, 4 - Math.abs(hour - 11)) / 2);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const spread = (total: number) => {
    const raw = weights.map((weight) => (total * weight) / totalWeight);
    const whole = raw.map(Math.floor);
    let rest = total - whole.reduce((sum, n) => sum + n, 0);
    for (const index of raw.map((n, i) => [n - Math.floor(n), i] as const).sort((a, b) => b[0] - a[0]).map(([, i]) => i)) {
      if (rest <= 0) break;
      whole[index] += 1;
      rest -= 1;
    }
    return whole;
  };
  const leads = spread(totals.leads);
  const bookings = spread(totals.bookings);
  const cancellations = spread(totals.cancellations);
  const messages = spread(totals.messages);
  return hours.map((hour, index) => ({
    hour,
    leads: leads[index],
    bookings: bookings[index],
    cancellations: cancellations[index],
    webhooks: 0,
    messages: messages[index],
  }));
}

/** A synthetic Daily Operations snapshot for the desk's "Operations today" strip in mock mode (no real data). */
export function syntheticDailyOperationsSnapshot(): DailyOperationsSnapshot {
  return {
    timezone: "America/New_York",
    today: SYNTHETIC_BUSINESS_DAY,
    yesterday: "2026-09-30",
    generated_at: SYNTHETIC_AS_OF,
    redis: { configured: false, mode: "stream" },
    metrics: {
      leads: { today: 42, yesterday: 51, yesterday_by_now: 38, form: 30, call: 12, duplicate_form: 3, duplicate_call: 1 },
      bookings: { today: 6, yesterday: 9, yesterday_by_now: 5 },
      cancellations: { today: 1, yesterday: 2, yesterday_by_now: 1 },
      texts: { today: 31, yesterday: 40, yesterday_by_now: 29, deferred: 0, held_now: 2, skipped: 1, failed: 0, unreconstructable_sent_day: 0 },
      webhooks: {
        lead_created: { today: 0, yesterday: null },
        priority_updated: { today: 0, yesterday: null },
        booking_status_changed: { today: 0, yesterday: null },
        booked: { today: 0, yesterday: null },
        release: { today: 0, yesterday: null },
      },
      intakes: { opened_today: 4, still_open: 2 },
      exceptions: { zip_missing: 0, crm_failed: 0, dead_letter: 0, adoption_conflict: 0 },
      sheet_sync: { completed: 0, failed: 0 },
    },
    origins: { granot_lead_created: 0, ringcentral: 12, wordpress_form: 30, best_relocation_sheet: 0, vantage_admin: 0 },
    companies: [],
    hourly: {
      today: syntheticHourly({ leads: 42, bookings: 6, cancellations: 1, messages: 31 }, 15),
      yesterday: syntheticHourly({ leads: 51, bookings: 9, cancellations: 2, messages: 40 }, 20),
    },
  };
}
