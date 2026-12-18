/**
 * Today › Pulse (Owner, approved second revision, Today T1): the pure rules behind the six totals, the Outreach Desk
 * row and the Sales reps table. Every number comes from a real read or reads as unavailable; nothing is invented.
 */
import type { SalesOutreachDailyCallGoalRow, SalesOutreachTeamDto } from "@/lib/api/salesOutreach";
import { TODAY_UNKNOWN_REP_ID, type TodaySummary, type TodayTotalPair } from "@/lib/api/todaySummary";

/** Which direction is good: more leads is good, fewer cancels is good, spend is neutral. */
export type DeltaPolarity = "more_is_good" | "less_is_good" | "neutral";
export type DeltaTone = "good" | "bad" | "flat";
export type PulseDelta = { label: string; tone: DeltaTone; title: string };

export const pulseCopy = {
  compared: (time: string) => `Compared with yesterday at ${time}`,
  unavailable: "Unavailable",
  pending: "…",
  newLabel: "New",
  dash: "—",
  deltaTitleMoney: (yesterday: string) => `Yesterday at this time: ${yesterday}`,
  noHistory: "No comparison: yesterday has no record.",
  tiles: {
    leads: "Leads",
    bookings: "Bookings",
    cancellations: "Cancels",
    texts: "Texts",
    spend: "Spend today",
    toFinish: "Bookings to finish",
  },
  unpricedNote: (unpriced: number, unmapped: number) =>
    [unpriced ? `${unpriced} unpriced` : "", unmapped ? `${unmapped} unmapped` : ""].filter(Boolean).join(" · ") + (unpriced + unmapped === 1 ? " lead" : " leads"),
  desk: {
    title: "Outreach Desk",
    unassigned: "Unassigned",
    overdue: "Overdue",
    callbacks: "Callbacks due",
    callbacksTitle: "Callbacks with an appointment in the last 30 days or later today that still need a call.",
    open: "Open Desk",
    href: "/outreach-desk?view=team",
    loadError: "The Outreach Desk counts could not load.",
  },
  reps: {
    title: "Sales reps",
    insights: "Insights",
    insightsHref: "/insights?tab=team",
    columns: { rep: "Rep", yesterday: "Calls yesterday", today: "Calls today", booked: "Booked" },
    off: "Off",
    noGoal: "No goal",
    unknown: "Unknown",
    notOnRoster: "—",
    empty: "No reps on the roster today.",
    goalsOff: "Goal tracking is switched off in the Outreach Desk settings.",
    loadError: "Rep goals could not load.",
    unknownRep: "Unknown rep",
    metTitle: "Goal met",
    yesterdaySummary: (count: number, of: number) => ({ before: "Yesterday ", strong: `${count} of ${of}`, after: " hit goal" }),
    todaySummary: (actual: string, goal: number) => ({ before: "Today ", strong: `${actual} / ${goal}`, after: " calls" }),
    pendingReps: (n: number) => ` · ${n} pending`,
  },
  sources: {
    title: "Source companies",
    insights: "Insights",
    insightsHref: "/insights?tab=sources",
    columns: { company: "Company", leads: "Leads", booked: "Booked", spend: "Spend" },
    empty: "No leads or bookings yet today.",
    loadError: "Source companies could not load.",
    unpriced: (unpriced: number, unmapped: number) => [unpriced ? `${unpriced} unpriced` : "", unmapped ? `${unmapped} unmapped` : ""].filter(Boolean).join(" · "),
  },
} as const;

/** Whole-percent change against a positive known baseline, signed with a real minus. */
export function percentLabel(today: number, yesterday: number): string {
  const pct = Math.round(((today - yesterday) / yesterday) * 100);
  if (pct === 0) return "0%";
  return pct > 0 ? `+${pct}%` : `−${Math.abs(pct)}%`;
}

/**
 * The chip beside a total. `null` today (pending or unavailable) gets no chip. A missing yesterday reads
 * "Unavailable"; zero yesterday reads "New" (or a dash when today is zero too). Otherwise a whole percent, coloured by
 * whether that direction is good.
 */
export function pulseDelta(today: number | null, yesterday: number | null | undefined, polarity: DeltaPolarity, format: (n: number) => string = String): PulseDelta | null {
  if (today === null) return null;
  if (yesterday === null || yesterday === undefined) return { label: pulseCopy.unavailable, tone: "flat", title: pulseCopy.noHistory };
  const title = pulseCopy.deltaTitleMoney(format(yesterday));
  if (yesterday === 0) {
    if (today === 0) return { label: pulseCopy.dash, tone: "flat", title };
    return { label: pulseCopy.newLabel, tone: polarity === "neutral" ? "flat" : polarity === "more_is_good" ? "good" : "bad", title };
  }
  const label = percentLabel(today, yesterday);
  const direction = Math.sign(today - yesterday) * (label === "0%" ? 0 : 1);
  const tone: DeltaTone =
    polarity === "neutral" || direction === 0 ? "flat" : (direction > 0) === (polarity === "more_is_good") ? "good" : "bad";
  return { label, tone, title };
}

export type PulseTile = {
  key: "leads" | "bookings" | "cancellations" | "texts" | "spend" | "toFinish";
  label: string;
  /** Display value: a number in words, "…" while loading, or "Unavailable". */
  value: string;
  delta: PulseDelta | null;
  note?: string;
  /** Where the total opens; texts have no queue of their own. */
  href?: string;
};

export const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);

const countText = (n: number) => new Intl.NumberFormat("en-US").format(n);

/**
 * The six totals. `summary` undefined = still loading; an unavailable section reads "Unavailable". Bookings to finish
 * is the Bookings badge's own count (new jobs only) with no comparison: no earlier counts are recorded yet.
 */
export function pulseTiles(input: {
  summary: TodaySummary | undefined;
  summaryFailed: boolean;
  toFinish: number | null | undefined;
  toFinishFailed: boolean;
}): PulseTile[] {
  const { summary, summaryFailed } = input;
  const t = pulseCopy.tiles;
  const pending = !summary && !summaryFailed;
  const totals = summary?.totals.status === "ok" ? summary.totals : null;
  const pairTile = (key: "leads" | "bookings" | "cancellations" | "texts", polarity: DeltaPolarity, href: string | undefined): PulseTile => {
    const pair: TodayTotalPair | null = totals ? totals[key] : null;
    return {
      key,
      label: t[key],
      value: pair ? countText(pair.today) : pending ? pulseCopy.pending : pulseCopy.unavailable,
      delta: pair ? pulseDelta(pair.today, pair.yesterday_same_time, polarity) : null,
      href,
    };
  };
  const spend = summary?.spend.status === "ok" ? summary.spend : null;
  const spendToday = spend?.today_cents ?? null;
  const unpriced = spend?.unpriced_today ?? 0;
  const unmapped = spend?.unmapped_today ?? 0;
  const toFinishKnown = typeof input.toFinish === "number";
  return [
    pairTile("leads", "more_is_good", "/leads"),
    pairTile("bookings", "more_is_good", "/bookings"),
    pairTile("cancellations", "less_is_good", "/bookings/cancellations"),
    pairTile("texts", "more_is_good", undefined),
    {
      key: "spend",
      label: t.spend,
      value: spendToday !== null ? money(spendToday) : pending ? pulseCopy.pending : pulseCopy.unavailable,
      delta: spendToday !== null ? pulseDelta(spendToday, spend?.yesterday_same_time_cents, "neutral", money) : null,
      note: spendToday !== null && unpriced + unmapped > 0 ? pulseCopy.unpricedNote(unpriced, unmapped) : undefined,
      href: "/?tab=finance",
    },
    {
      key: "toFinish",
      label: t.toFinish,
      value: toFinishKnown ? countText(input.toFinish!) : input.toFinishFailed ? pulseCopy.unavailable : pulseCopy.pending,
      delta: null,
      href: "/intakes",
    },
  ];
}

export type RepCallCell = { text: string; met: boolean; state: "goal" | "off" | "no_goal" | "unknown" | "absent" };

export function repCallCell(row: SalesOutreachDailyCallGoalRow | undefined): RepCallCell {
  const r = pulseCopy.reps;
  if (!row) return { text: r.notOnRoster, met: false, state: "absent" };
  if (row.goal_state === "goal") {
    if (row.actual_confirmed === null || row.goal === null) return { text: r.unknown, met: false, state: "unknown" };
    return { text: `${row.actual_confirmed} / ${row.goal}`, met: row.goal_reached === true, state: "goal" };
  }
  if (row.goal_state === "no_goal_today") {
    return row.goal_provenance.basis === "not_scheduled" ? { text: r.off, met: false, state: "off" } : { text: r.noGoal, met: false, state: "no_goal" };
  }
  return { text: r.unknown, met: false, state: "unknown" };
}

export type PulseRepRow = { agentId: string; name: string; yesterday: RepCallCell; today: RepCallCell; booked: string };

/** Today's roster first, then anyone only on yesterday's; booked comes from bookings entered today. */
export function pulseRepRows(input: {
  today: SalesOutreachTeamDto | undefined;
  yesterday: SalesOutreachTeamDto | undefined;
  repBookings: TodaySummary["rep_bookings"] | undefined;
}): PulseRepRow[] {
  const todayRows = input.today?.daily_call_goals ?? [];
  const yesterdayRows = input.yesterday?.daily_call_goals ?? [];
  const yesterdayById = new Map(yesterdayRows.map((row) => [row.agent_id, row]));
  const todayById = new Map(todayRows.map((row) => [row.agent_id, row]));
  const order = [...todayRows.map((row) => row.agent_id), ...yesterdayRows.map((row) => row.agent_id).filter((id) => !todayById.has(id))];
  const booked = input.repBookings?.status === "ok" ? new Map(input.repBookings.rows.map((row) => [row.agent_id, row.bookings])) : null;
  // Bookings entered today by a rep on neither day's roster, or with no identified rep, still get a row.
  for (const row of input.repBookings?.status === "ok" ? input.repBookings.rows : []) if (!order.includes(row.agent_id)) order.push(row.agent_id);
  const bookedNames = new Map((input.repBookings?.status === "ok" ? input.repBookings.rows : []).map((row) => [row.agent_id, row.agent_name]));
  return order.map((agentId) => {
    const todayRow = todayById.get(agentId);
    const yesterdayRow = yesterdayById.get(agentId);
    return {
      agentId,
      name: todayRow?.agent_name ?? yesterdayRow?.agent_name ?? (agentId === TODAY_UNKNOWN_REP_ID ? pulseCopy.reps.unknownRep : bookedNames.get(agentId)) ?? pulseCopy.reps.unknownRep,
      yesterday: repCallCell(yesterdayRow),
      today: repCallCell(todayRow),
      booked: booked ? String(booked.get(agentId) ?? 0) : input.repBookings ? pulseCopy.dash : pulseCopy.pending,
    };
  });
}

/** "Yesterday 3 of 4 hit goal" and "Today 338 / 400 calls", or null when that day's goals are unknown. */
export function repSummaries(today: SalesOutreachTeamDto | undefined, yesterday: SalesOutreachTeamDto | undefined) {
  const r = pulseCopy.reps;
  const atGoal = yesterday?.goal_metrics_enabled ? yesterday.goals?.reps_at_goal : null;
  const calls = today?.goal_metrics_enabled ? today.goals?.outbound_calls : null;
  return {
    yesterday: atGoal && atGoal.of > 0 ? { ...r.yesterdaySummary(atGoal.count, atGoal.of), pending: atGoal.pending > 0 ? r.pendingReps(atGoal.pending) : "" } : null,
    today: calls && calls.goal > 0 ? r.todaySummary(calls.actual === null ? r.unknown : countText(calls.actual), calls.goal) : null,
  };
}

/** The business day before `day` (`YYYY-MM-DD`), calendar arithmetic only. */
export function previousBusinessDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}
