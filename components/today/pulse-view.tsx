"use client";
/**
 * Today › Pulse (Owner, approved second revision, Today T1): six totals compared with yesterday at the same time, the
 * Outreach Desk row, Sales reps against their frozen daily goals, and Source companies. No trend lines.
 *
 * `PulseView` is pure over its props (the container `PulseTab` owns the queries), so it renders the same in tests as
 * in the browser. A pending value reads "…", a failed read says so, and nothing falls back to another count.
 */
import { icons } from "@/components/ui/crm/icons";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";
import { useTeam } from "@/components/outreach-desk/data/use-desk-reads";
import { IdentityLabel } from "../setup/identity";
import { ReadFailure, SkeletonLine } from "@/components/ui/crm";
import { newBookingCount } from "@/lib/api/bookingsToFinish";
import { fetchGranotLifecycleHealth } from "@/lib/api/granotLifecycle";
import type { SalesOutreachTeamDto } from "@/lib/api/salesOutreach";
import { fetchTodaySummary, type TodaySummary } from "@/lib/api/todaySummary";
import { queryKeys } from "@/lib/query/keys";
import {
  money,
  previousBusinessDay,
  pulseCopy,
  pulseRepRows,
  pulseTiles,
  repSummaries,
  type PulseRepRow,
  type PulseTile,
  type RepCallCell,
} from "./pulse-model";

const SUMMARY_REFRESH_MS = 60_000;
const HEALTH_REFRESH_MS = 5 * 60_000;

export type PulseViewProps = {
  summary: TodaySummary | undefined;
  summaryError?: unknown;
  toFinish: number | null | undefined;
  toFinishError?: unknown;
  teamToday: SalesOutreachTeamDto | undefined;
  teamTodayError?: unknown;
  teamYesterday: SalesOutreachTeamDto | undefined;
};

const DeskIcon = icons["outreach-desk"];
const metricIcons = {
  leads: icons.leads, bookings: icons.bookings, cancellations: icons.cancels,
  texts: icons.texts, spend: icons.finance, toFinish: icons.finish,
};

function Tile({ tile }: { tile: PulseTile }) {
  const Icon = metricIcons[tile.key];
  const body = (
    <>
      <span className="tp-label"><Icon aria-hidden="true" size={16} />{tile.label}</span>
      <span className="tp-value">
        <strong>{tile.value}</strong>
        {tile.delta ? (
          <span className={`tp-delta tp-delta--${tile.delta.tone}`} title={tile.delta.title}>
            {tile.delta.label}
          </span>
        ) : null}
      </span>
      {tile.note ? <span className="tp-note">{tile.note}</span> : null}
    </>
  );
  return tile.href ? (
    <Link href={tile.href} className="tp-tile" data-tile={tile.key}>
      {body}
    </Link>
  ) : (
    <div className="tp-tile" data-tile={tile.key}>
      {body}
    </div>
  );
}

function DeskRow({ team, teamError, summary }: { team: SalesOutreachTeamDto | undefined; teamError?: unknown; summary: TodaySummary | undefined }) {
  const d = pulseCopy.desk;
  const teamValue = (n: number | null | undefined) => (typeof n === "number" ? String(n) : team ? pulseCopy.unavailable : teamError ? pulseCopy.unavailable : pulseCopy.pending);
  const callbacks = summary ? (summary.callbacks_due.status === "ok" ? String(summary.callbacks_due.count) : pulseCopy.unavailable) : pulseCopy.pending;
  const queues: Array<[string, string, string?]> = [
    [teamValue(team?.unassigned.count), d.unassigned],
    [teamValue(team?.distinct_overdue_leads.value), d.overdue],
    [callbacks, d.callbacks, d.callbacksTitle],
  ];
  return (
    <section className="today-card tp-desk" aria-labelledby="tp-desk-title" data-testid="pulse-desk">
      <h2 id="tp-desk-title">
        <DeskIcon aria-hidden="true" />
        {d.title}
      </h2>
      <div className="tp-queues">
        {queues.map(([value, label, title]) => (
          <span className="tp-queue" key={label} title={title}>
            <b>{value}</b> {label}
          </span>
        ))}
      </div>
      <Link className="tp-link tp-link--teal" href={d.href}>
        {d.open} <ArrowUpRight aria-hidden="true" />
      </Link>
    </section>
  );
}

function CallCell({ cell }: { cell: RepCallCell }) {
  return (
    <span className={cell.met ? "tp-yes" : cell.state === "goal" ? undefined : "today-muted"} title={cell.met ? pulseCopy.reps.metTitle : undefined}>
      {cell.met ? <Check aria-label={pulseCopy.reps.metTitle} /> : null}
      {cell.text}
    </span>
  );
}

function RepsCard({ rows, today, yesterday, error }: { rows: PulseRepRow[] | null; today: SalesOutreachTeamDto | undefined; yesterday: SalesOutreachTeamDto | undefined; error?: unknown }) {
  const r = pulseCopy.reps;
  const goalsOff = today ? !today.goal_metrics_enabled || today.daily_call_goals === null : false;
  const sums = repSummaries(today, yesterday);
  return (
    <section className="today-card tp-panel" aria-labelledby="sales-reps-title" id="sales-reps" data-testid="pulse-reps">
      <div className="tp-title">
        <h2 id="sales-reps-title">{r.title}</h2>
        <Link className="tp-link" href={r.insightsHref}>
          {r.insights} <ArrowRight aria-hidden="true" />
        </Link>
      </div>
      {error && !today ? (
        <ReadFailure what={r.loadError} error={error} inset />
      ) : goalsOff ? (
        <p className="today-empty">{r.goalsOff}</p>
      ) : rows === null ? (
        <div className="tp-skeleton">
          <SkeletonLine />
          <SkeletonLine width="70%" />
        </div>
      ) : rows.length === 0 ? (
        <p className="today-empty">{r.empty}</p>
      ) : (
        <table className="today-table tp-reps">
          <thead>
            <tr>
              <th scope="col">{r.columns.rep}</th>
              <th scope="col">{r.columns.yesterday}</th>
              <th scope="col">{r.columns.today}</th>
              <th scope="col">{r.columns.booked}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.agentId} data-agent={row.agentId}>
                <th scope="row">
                  <IdentityLabel kind="agent" id={row.agentId} name={row.name || r.unknownRep}/>
                </th>
                <td>
                  <CallCell cell={row.yesterday} />
                </td>
                <td>
                  <CallCell cell={row.today} />
                </td>
                <td>{row.booked}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {sums.yesterday || sums.today ? (
        <div className="tp-summary">
          <span>
            {sums.yesterday ? (
              <>
                {sums.yesterday.before}
                <b>{sums.yesterday.strong}</b>
                {sums.yesterday.after}
                {sums.yesterday.pending}
              </>
            ) : null}
          </span>
          <span>
            {sums.today ? (
              <>
                {sums.today.before}
                <b>{sums.today.strong}</b>
                {sums.today.after}
              </>
            ) : null}
          </span>
        </div>
      ) : null}
    </section>
  );
}

function SourcesCard({ summary, error }: { summary: TodaySummary | undefined; error?: unknown }) {
  const s = pulseCopy.sources;
  const section = summary?.sources;
  return (
    <section className="today-card tp-panel" aria-labelledby="tp-sources-title" data-testid="pulse-sources">
      <div className="tp-title">
        <h2 id="tp-sources-title">{s.title}</h2>
        <Link className="tp-link" href={s.insightsHref}>
          {s.insights} <ArrowRight aria-hidden="true" />
        </Link>
      </div>
      {(error && !summary) || section?.status === "unavailable" ? (
        <ReadFailure what={s.loadError} error={error ?? pulseCopy.unavailable} inset />
      ) : !section ? (
        <div className="tp-skeleton">
          <SkeletonLine />
          <SkeletonLine width="70%" />
        </div>
      ) : section.rows.length === 0 ? (
        <p className="today-empty">{s.empty}</p>
      ) : (
        <table className="today-table tp-sources">
          <thead>
            <tr>
              <th scope="col">{s.columns.company}</th>
              <th scope="col">{s.columns.leads}</th>
              <th scope="col">{s.columns.booked}</th>
              <th scope="col">{s.columns.spend}</th>
            </tr>
          </thead>
          <tbody>
            {section.rows.map((row) => (
              <tr key={row.key} data-source={row.key}>
                <th scope="row">
                  <IdentityLabel kind="source_company" id={row.key} name={row.label}/>
                </th>
                <td>{row.leads}</td>
                <td>{row.booked}</td>
                <td>
                  {money(row.spend_cents)}
                  {row.unpriced + row.unmapped > 0 ? <span className="tp-note tp-note--block">{s.unpriced(row.unpriced, row.unmapped)}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function PulseView(props: PulseViewProps) {
  const { summary, summaryError, teamToday, teamTodayError, teamYesterday } = props;
  const tiles = pulseTiles({ summary, summaryFailed: Boolean(summaryError) && !summary, toFinish: props.toFinish, toFinishFailed: Boolean(props.toFinishError) });
  const rows = teamToday ? pulseRepRows({ today: teamToday, yesterday: teamYesterday, repBookings: summary?.rep_bookings }) : null;
  return (
    <div className="tp-page" data-testid="today-pulse">
      <section className="today-card tp-strip" aria-label="Today's totals" data-testid="pulse-totals">
        {tiles.map((tile) => (
          <Tile key={tile.key} tile={tile} />
        ))}
      </section>
      <DeskRow team={teamToday} teamError={teamTodayError} summary={summary} />
      <div className="tp-grid">
        <RepsCard rows={rows} today={teamToday} yesterday={teamYesterday} error={teamTodayError} />
        <SourcesCard summary={summary} error={summaryError} />
      </div>
    </div>
  );
}

/** The Owner summary read, once a minute while the tab is visible. */
export function useTodaySummary() {
  return useQuery({
    queryKey: queryKeys.today.summary(),
    queryFn: ({ signal }) => fetchTodaySummary(signal),
    staleTime: SUMMARY_REFRESH_MS,
    refetchInterval: SUMMARY_REFRESH_MS,
    refetchIntervalInBackground: false,
  });
}

/** The queries behind the Pulse. Bookings to finish shares the Bookings badge's read and count (new jobs only). */
export function PulseTab() {
  const summary = useTodaySummary();
  const health = useQuery({
    queryKey: queryKeys.granotLifecycle.health(),
    queryFn: fetchGranotLifecycleHealth,
    select: (data) => newBookingCount(data.open_cases),
    staleTime: HEALTH_REFRESH_MS,
    refetchInterval: HEALTH_REFRESH_MS,
  });
  const teamToday = useTeam(null, true);
  const yesterdayDay = teamToday.data?.business_day ? previousBusinessDay(teamToday.data.business_day) : null;
  const teamYesterday = useTeam(yesterdayDay, Boolean(yesterdayDay));
  return (
    <PulseView
      summary={summary.data}
      summaryError={summary.error}
      toFinish={health.data}
      toFinishError={health.error}
      teamToday={teamToday.data}
      teamTodayError={teamToday.error}
      teamYesterday={teamYesterday.data}
    />
  );
}
