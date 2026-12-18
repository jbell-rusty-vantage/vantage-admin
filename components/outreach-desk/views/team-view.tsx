"use client";
/**
 * Team outreach (ADM-5; SPECIFICATION §6.2, references/manager-desk.webp). Owner and Manager see the same desk (V02);
 * server capabilities decide the commands. M1 parts first: the four summary cards and the Daily call goals table
 * (`GET /team`). Then the compact Operations today strip and Leads needing attention.
 *
 * Rendering rules (server handoff): a null count is pending, never 0; `cadence_disabled` / `cadence_shadow` metrics
 * are unavailable; 108/100 shows a capped bar and 0 remaining; zero-goal reps say "No goal today" and are outside the
 * denominator; the label is the server's count scope ("Outbound calls"), with "Other outbound" kept separate. Nothing
 * here computes overdue or order. A failed `GET /team` (or attention queue) read is said in words, never left as
 * skeletons (ADM-0).
 */
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Calendar, CircleAlert, Clock3, Info, Users } from "lucide-react";
import { fetchDailyOperationsSnapshot, normalizeDailyOperationsSnapshot } from "@/lib/api/dailyOperations";
import { queryKeys } from "@/lib/query/keys";
import type { SalesOutreachCapabilitiesDto, SalesOutreachDailyCallGoalRow, SalesOutreachQueueRowDto, SalesOutreachTeamDto } from "@/lib/api/salesOutreach";
import { useQueue, useTeam } from "../data/use-desk-reads";
import { useDeskUrl } from "../data/use-desk-url";
import { QueueFilters, SortControl } from "./sort-guide";
import { deskViewHref } from "../data/desk-url";
import type { DeskViewer } from "../shell/desk-shell";
import {
  absoluteTime,
  alternateCountText,
  businessDateLabel,
  cadenceMetricText,
  goalCoverageNote,
  nyDate,
  otherOutboundFootnote,
  otherOutboundTitle,
  ownerText,
  percentText,
  priorityPill,
  interactionText,
  moveDateRange,
  moveDateText,
  repProgressLabel,
  repZeroActivityTitle,
  rowIssue,
  shortDateLabel,
  unassignedCaption,
  jobLabel,
} from "../lib/format";
import type { MovePreset } from "../data/desk-url";
import { useDeskNow } from "../data/use-desk-now";
import { deskCopy } from "../outreach-desk-copy";
import { CopyJobButton, DeskHeader, DeskSelect, FreshnessChips, Pill, ReadFailure, SearchBox, Avatar, SkeletonLine, SummaryCard, Track } from "../primitives";
import { RepPerformance } from "./rep-performance";
import { DeskCount, useChangeFlash } from "../live-motion";
import { LeadCostCard } from "./lead-cost-card";
import { LeadPanel, type RepOption } from "./lead-panel";
import { DeskIcon } from "../desk-icons";
import { Selection } from "./workspace";
import { PoolStatus, PoolWorkload } from "./pool-status";

const c = deskCopy.team;
const t = deskCopy.text;

type WorkflowFilter = "all" | "new" | "quoted" | "other" | "pool";
type SortValue = "urgency" | "lead_received" | "last_interaction" | "move_date";

function scopeSubtitle(team: SalesOutreachTeamDto): string {
  const scope = team.goals?.count_scope;
  const words = scope === "eligible_new_quoted" ? c.goals.scopeEligible : scope === "mixed" ? c.goals.scopeMixed : c.goals.scopeAll;
  return c.goals.subtitle(words);
}

function GoalRow({ row, workflow }: { row: SalesOutreachDailyCallGoalRow; workflow: WorkflowFilter }) {
  const progress = repProgressLabel(row);
  const overdue = cadenceMetricText(row.overdue_leads);
  const hasGoal = row.goal_state === "goal";
  // The other scope's count ("12 to enrolled Leads", C1b) and capture coverage in words (partial vs unknown).
  const alternate = alternateCountText(row.count_scope, row.alternate_scope ? { count_scope: row.alternate_scope.count_scope, actual: row.alternate_scope.actual_confirmed } : null);
  const coverage = hasGoal ? goalCoverageNote(row.coverage) : null;
  const flash = useChangeFlash(`${row.actual_confirmed}|${row.goal_reached}`);
  return (
    <tr data-agent={row.agent_id} data-selectable="true" onClick={(e) => {
      if (!(e.target as Element).closest("a,button,[popover]")) e.currentTarget.querySelector("a")?.click();
    }} className={flash ? "od-flash" : undefined}>
      <th scope="row" className="od-strong">
        <div className="od-person"><Avatar name={row.agent_name ?? t.unknownRep} size="sm" />{row.agent_name ?? t.unknownRep}</div>
      </th>
      <td>
        <span className="od-nowrap" title={repZeroActivityTitle(row)}>
          {hasGoal ? (
            <>
              <DeskCount value={row.actual_confirmed} /> / {row.goal ?? "—"}
            </>
          ) : row.actual_confirmed !== null ? c.goals.callsOnly(row.actual_confirmed) : "—"}
        </span>
        {row.actual_awaiting_confirmation ? (
          <span className="od-cell__sub" title={c.goals.awaitingTitle}>
            {c.goals.awaiting(row.actual_awaiting_confirmation)}
          </span>
        ) : null}
        <div className="od-small-progress">{hasGoal ? <Track progress={row.progress} label={progress.text} /> : row.goal_label}{coverage?.text}</div>
        {(alternate || row.other_outbound.count) ? <>
          <button className="od-goal-info" aria-label={`Call counts for ${row.agent_name ?? t.unknownRep}`} popoverTarget={`counts-${row.agent_id}`}><DeskIcon name="info" size={14} /></button>
          <div className="od-pop" id={`counts-${row.agent_id}`} popover="auto">
          <h3>{row.agent_name ?? t.unknownRep} · Call counts</h3>
          {alternate ? (
          <span className="od-cell__sub od-nowrap" title={alternate.title} data-testid="goal-row-alternate">
            {alternate.text}
          </span>
        ) : null}
        {row.other_outbound.count ? (
          <span className="od-cell__sub" title={otherOutboundTitle(row.other_outbound, row.count_scope)} data-testid="goal-row-other">
            {c.cards.otherOutbound(String(row.other_outbound.count))}
          </span>
        ) : null}
        {row.other_outbound.count ? <p style={{ whiteSpace: "pre-line" }}>{otherOutboundTitle(row.other_outbound, row.count_scope)}</p> : null}
          </div>
        </> : null}
      </td>
      <td className="od-goal-progress">
        {hasGoal ? (
          <div className="od-goal-progress__inner">
            <Track progress={row.progress} done={row.goal_reached === true} label={`${row.agent_name ?? t.unknownRep}: ${progress.text}`} />
            <span className={progress.tone === "green" ? "od-text-green od-goal-progress__label" : "od-text-muted od-goal-progress__label"}>{progress.text}</span>
          </div>
        ) : (
          <span className="od-text-muted">{row.goal_label}</span>
        )}
        {coverage ? (
          <span className="od-cell__sub" title={coverage.title}>
            {coverage.text}
          </span>
        ) : null}
      </td>
      <td>{hasGoal ? <DeskCount value={row.remaining} /> : "—"}</td>
      <td>
        {overdue.available ? (
          <span className={row.overdue_leads.value ? "od-text-red od-strong-red" : "od-text-muted"}>
            {row.overdue_leads.value ? c.goals.overdueCount(row.overdue_leads.value) : c.goals.noneOverdue}
          </span>
        ) : (
          <span className="od-text-muted" title={overdue.reason ?? undefined}>
            —
          </span>
        )}
      </td>
      <td>
        <Link
          className="od-go-link"
          href={`${deskViewHref("my", { agent: row.agent_id })}${workflow !== "all" ? `&workflow=${workflow}` : ""}`}
          aria-label={`${c.goals.viewQueue}: ${row.agent_name ?? t.unknownRep}`}
        >
          <DeskIcon name="right" />
        </Link>
      </td>
    </tr>
  );
}

export function AttentionRow({ row, asOf, relativeNow, selected, onSelect }: { row: SalesOutreachQueueRowDto; asOf: string; relativeNow: string; selected: boolean; onSelect: (id: string) => void }) {
  const issue = rowIssue(row, asOf);
  const pill = priorityPill(row);
  const IssueIcon = issue.icon === "alert" ? CircleAlert : issue.icon === "clock" ? Clock3 : Info;
  return (
    <tr
      data-selectable="true"
      aria-selected={selected}
      tabIndex={0}
      data-subject={row.subject_id}
      onClick={() => onSelect(row.subject_id)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(row.subject_id);
        }
      }}
    >
      <td>
        {row.name && <strong>{row.name}<br /></strong>}<span className="od-strong od-job">{jobLabel(row.job_no, row.subject_status !== "review")}</span>
        {row.phone ? <span className="od-cell__sub">{row.phone}</span> : null}
        <span className="od-mobile-meta">{ownerText(row)} · {row.pool ? "Pool" : pill.text}</span>
      </td>
      <td>{ownerText(row)}</td>
      <td>
        <Pill variant={row.pool ? "neutral" : pill.variant}>{row.pool ? "Pool" : pill.text}</Pill>
      </td>
      <td>
        {row.pool ? <PoolStatus pool={row.pool} asOf={asOf} /> : <span className={`od-issue od-issue--${issue.tone}`} title={issue.title}>
          <IssueIcon aria-hidden="true" />
          {issue.text}
        </span>}
        <span className="od-mobile-meta">{interactionText(row.last_interaction_at, relativeNow)}</span>
      </td>
      <td title={row.move_date ?? undefined}>{moveDateText(row.move_date, relativeNow)}</td>
      <td title={absoluteTime(row.last_interaction_at)}>{interactionText(row.last_interaction_at, relativeNow)}</td>
      <td>
        <div className="od-row-actions">
          <CopyJobButton jobNo={row.job_pending ? null : row.job_no} />
        </div>
      </td>
    </tr>
  );
}

function OperationsStrip() {
  const snapshot = useQuery({
    queryKey: queryKeys.dailyOperations.snapshot(),
    queryFn: async () => normalizeDailyOperationsSnapshot(await fetchDailyOperationsSnapshot()),
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    retry: false,
  });
  const m = snapshot.data?.metrics;
  const unreconstructable = m?.texts.unreconstructable_sent_day ?? 0;
  return (
    <section className="od-card od-ops" aria-label={c.operations.title} data-testid="operations-strip">
      <span className="od-ops__title">
        <Calendar aria-hidden="true" width={16} height={16} />
        {c.operations.title}
      </span>
      {snapshot.isError ? (
        <span className="od-text-muted">{c.operations.unavailable}</span>
      ) : (
        <span className="od-ops__metrics">
          <span>
            {c.operations.leads} <strong>{m ? m.leads.today : "…"}</strong>
          </span>
          <span>
            {c.operations.bookings} <strong>{m ? m.bookings.today : "…"}</strong>
          </span>
          <span>
            {c.operations.cancellations} <strong>{m ? m.cancellations.today : "…"}</strong>
          </span>
          <span title={c.operations.textsScope}>
            {c.operations.texts} <strong>{m ? m.texts.today : "…"}</strong> <span className="od-text-muted">({c.operations.textsScope})</span>
          </span>
          {unreconstructable > 0 ? <span className="od-text-amber">{c.operations.unreconstructable(unreconstructable)}</span> : null}
        </span>
      )}
      <Link href="/daily" className="od-ops__link">
        {c.operations.open}
        <ArrowRight aria-hidden="true" width={14} height={14} />
      </Link>
    </section>
  );
}

export function TeamView({ viewer, capabilities }: { viewer: DeskViewer; capabilities: SalesOutreachCapabilitiesDto }) {
  const url = useDeskUrl(viewer.role);
  const day = url.get("day");
  const agent = url.get("agent");
  const performance = url.get("section") === "performance";
  const assigned = url.get("assigned") ?? (url.get("unassigned") === "true" ? "unassigned" : agent ?? "all");
  const unassigned = assigned === "unassigned";
  const queueAgent = unassigned || assigned === "all" ? null : assigned;
  const workflow = (url.get("workflow") ?? "all") as WorkflowFilter;
  const q = url.get("q");
  const sort = (url.get("sort") ?? "lead_received") as SortValue;
  const lead = url.get("lead");
  const move = url.get("move") as MovePreset | null;
  const priority = url.get("priority");
  const state = (url.get("state") ?? "needs_contact") as "needs_contact" | "all_active";

  const team = useTeam(day, true);
  const data = team.data;
  // A failed read with nothing cached: every placeholder says "Unavailable" instead of loading forever.
  const failed = Boolean(team.error) && !data;
  const asOf = data?.as_of ?? capabilities.as_of;
  const now = useDeskNow(asOf);
  const today = nyDate(asOf);
  const cadenceOn = capabilities.controls.cadence_shadow_enabled || capabilities.controls.cadence_enforcement_enabled;
  const attentionQueue = useQueue(
    {
      agent_id: queueAgent,
      unassigned: workflow !== "pool" && unassigned,
      queue_scope: workflow === "pool" ? "pool" : null,
      workflow: workflow === "all" || workflow === "pool" ? null : workflow,
      search: q,
      sort,
      direction: sort === "move_date" ? "asc" : sort === "urgency" ? null : (url.get("direction") as "asc" | "desc" | null) ?? (sort === "lead_received" ? "desc" : "asc"),
      state,
      priority,
      ...moveDateRange(move, today),
      ...(!move ? { move_date_from: url.get("move_from"), move_date_to: url.get("move_to"), move_date_unknown: url.get("move_unknown") as "include" | "exclude" | "only" | null } : {}),
      limit: 10,
    },
    !performance && cadenceOn,
  );

  const { update } = url;
  useEffect(() => {
    if (attentionQueue.revoked && lead) update({ lead: null }, { replace: true });
  }, [attentionQueue.revoked, lead, update]);
  const rows = data?.daily_call_goals ?? null;
  const reps: RepOption[] = useMemo(
    () => (rows ?? []).map((row) => ({ id: row.agent_id, name: row.agent_name ?? t.unknownRep })),
    [rows],
  );
  const selectedRep = agent ? (rows?.find((row) => row.agent_id === agent) ?? null) : null;
  const shownRows = rows ? (agent ? rows.filter((row) => row.agent_id === agent) : rows) : null;

  const dayOptions = (() => {
    const options: { value: string; label: string }[] = [{ value: "", label: c.today }];
    for (let back = 1; back <= 6; back += 1) {
      const date = new Date(Date.parse(`${today}T12:00:00Z`) - back * 86_400_000).toISOString().slice(0, 10);
      options.push({ value: date, label: back === 1 ? t.yesterday : shortDateLabel(date) });
    }
    if (day && !options.some((option) => option.value === day)) options.push({ value: day, label: shortDateLabel(day) });
    return options;
  })();

  const goals = data?.goals ?? null;
  const goalsOff = data ? !data.goal_metrics_enabled || goals === null : false;
  const outbound = selectedRep
    ? { actual: selectedRep.actual_confirmed, goal: selectedRep.goal, progress: selectedRep.progress, pending: selectedRep.actual_confirmed === null ? 1 : 0, done: selectedRep.goal_reached === true }
    : !agent && goals
      ? { actual: goals.outbound_calls.actual, goal: goals.outbound_calls.goal, progress: goals.outbound_calls.progress, pending: goals.outbound_calls.pending_agent_ids.length, done: false }
      : null;
  // Card 1's secondary figure: the other scope's count for the team (or the selected rep), never the goal's.
  const outboundAlternate = selectedRep
    ? alternateCountText(selectedRep.count_scope, selectedRep.alternate_scope ? { count_scope: selectedRep.alternate_scope.count_scope, actual: selectedRep.alternate_scope.actual_confirmed } : null)
    : !agent && goals
      ? alternateCountText(goals.count_scope, goals.outbound_calls.alternate)
      : null;
  const outboundCaption = outbound
    ? outbound.pending
      ? c.cards.partial(outbound.pending)
      : percentText(outbound.progress)
        ? c.cards.ofGoal(percentText(outbound.progress) as string)
        : null
    : null;
  const otherFoot = goals ? otherOutboundFootnote(goals.count_scope, goals.other_outbound_total, goals.other_outbound_breakdown) : null;
  const atGoal = goals?.reps_at_goal ?? null;
  const overdueMetric = agent ? selectedRep?.overdue_leads : data?.distinct_overdue_leads;
  const overdue = overdueMetric ? cadenceMetricText(overdueMetric) : null;
  const quoted = data ? cadenceMetricText(data.quoted_overdue_leads) : null;
  const unassignedText = data ? unassignedCaption(data.unassigned) : null;

  const attentionRows = attentionQueue.first ? attentionQueue.rows : null;
  const attentionError = attentionQueue.query.error;
  const pool = attentionQueue.first?.pool_summary;
  const jump = (shared: boolean) => {
    url.update({ assigned: shared ? null : "unassigned", unassigned: null, workflow: shared ? "pool" : null,
      state: "all_active", move: null, move_from: null, move_to: null, move_unknown: null, priority: null, q: null, lead: null });
    document.getElementById("od-attention")?.scrollIntoView();
  };
  const loading = (width: number) => (failed ? t.unavailable : <SkeletonLine width={width} height={22} />);
  const scopeLabel = selectedRep ? (selectedRep.count_scope === "eligible_new_quoted" ? c.goals.scopeEligible : c.cards.outbound) : goals?.count_scope_label ?? c.cards.outbound;

  const ownerOptions = [
    { value: "all", label: c.allReps },
    ...reps.map((rep) => ({ value: rep.id, label: rep.name })),
    { value: "unassigned", label: c.unassigned },
  ];

  return (
    <>
      <div className="od-topbar">Outreach Desk <DeskIcon name="right" size={14} />Team overview<FreshnessChips freshness={data?.freshness} /></div>
      <div className="od-scroll" key={performance ? "performance" : "team"}>
        <div className="od-page">
          <DeskHeader title={deskCopy.titles.team} right={!performance && <>
            <DeskSelect icon={Calendar} label={c.pickDay} value={day ?? ""} options={dayOptions} onChange={(value) => url.update({ day: value || null })} />
            <DeskSelect icon={Users} label={c.allReps} value={agent ?? ""}
              options={[{ value: "", label: c.allReps }, ...reps.map((rep) => ({ value: rep.id, label: rep.name }))]}
              onChange={(value) => url.update({ agent: value || null, assigned: null, unassigned: null })} />
          </>} />
          <div className="od-tabs" role="group" aria-label="Team views">
            <button className="od-tab" aria-pressed={!performance} onClick={() => url.update({ section: null })}>Overview</button>
            <button className="od-tab" aria-pressed={performance} onClick={() => url.update({ section: "performance", lead: null })}>Performance</button>
          </div>
          {Boolean(team.error) && <ReadFailure what={deskCopy.readErrors.team} error={team.error} staleAsOf={data?.as_of} onRetry={() => void team.refetch()} testId="team-read-error" />}
          {performance ? <>
            <RepPerformance asOf={now} />
            {viewer.role === "owner" && <LeadCostCard />}
          </> : <>
          {data && !data.is_today && <p className="od-warning">Goals for {businessDateLabel(data.business_day)} · Overdue, shared pool, unassigned leads, operations and attention are live.</p>}
          <div className="od-summary-row od-strip">
            <SummaryCard
              testId="card-outbound"
              icon="call"
              tone="blue"
              title={scopeLabel}
              value={
                goalsOff ? (
                  t.unavailable
                ) : outbound ? (
                  <>
                    <DeskCount value={outbound.actual} />{outbound.goal !== null ? ` / ${outbound.goal}` : ` · ${selectedRep?.goal_label ?? "No goal"}`}
                  </>
                ) : (
                  data ? t.unavailable : loading(90)
                )
              }
              flashKey={outbound?.actual}
              progress={goalsOff || !outbound ? null : { value: outbound.progress, done: outbound.done, label: scopeLabel }}
              caption={
                goalsOff ? (
                  c.goals.unavailable
                ) : outboundCaption || outboundAlternate ? (
                  <>
                    {outboundCaption}
                    {outboundAlternate ? (
                      <span className="od-summary__alt" title={outboundAlternate.title} data-testid="card-outbound-alternate">
                        {outboundAlternate.text}
                      </span>
                    ) : null}
                  </>
                ) : null
              }
            />
            <SummaryCard
              testId="card-reps-at-goal"
              icon="goal"
              tone="green"
              title={agent ? c.cards.repsAtGoal + " · Team" : c.cards.repsAtGoal}
              value={
                goalsOff ? (
                  t.unavailable
                ) : atGoal ? (
                  <>
                    <DeskCount value={atGoal.count} /> / {atGoal.of}
                  </>
                ) : (
                  loading(60)
                )
              }
              flashKey={atGoal?.count}
              progress={goalsOff || !atGoal ? null : { value: atGoal.of ? atGoal.count / atGoal.of : null, done: atGoal.of > 0 && atGoal.count === atGoal.of, label: c.cards.repsAtGoal }}
              caption={
                goalsOff || !atGoal
                  ? null
                  : atGoal.of === 0
                    ? c.cards.noGoals
                    : atGoal.pending
                      ? c.cards.partial(atGoal.pending)
                      : c.cards.ofReps(percentText(atGoal.count / atGoal.of) as string)
              }
            />
            <SummaryCard
              testId="card-overdue"
              icon="overdue"
              tone="red"
              title={c.cards.overdue}
              value={overdue ? (overdue.available ? overdue.text : t.unavailable) : data ? t.unavailable : loading(40)}
              caption={overdue && !overdue.available ? overdue.reason : null}
            />
            <SummaryCard
              testId="card-quoted"
              icon="quoted"
              tone="amber"
              title={agent ? c.cards.quotedGaps + " · Team" : c.cards.quotedGaps}
              value={quoted ? (quoted.available ? quoted.text : t.unavailable) : loading(40)}
              caption={quoted && !quoted.available ? quoted.reason : null}
            />
          </div>

          <section className="od-card" aria-labelledby="od-goals-title" data-testid="daily-call-goals">
            <div className="od-card__head">
              <div>
                <h2 id="od-goals-title" className="od-card__title">
                  {c.goals.title}
                </h2>
                <p className="od-card__subtitle">{data && (businessDateLabel(data.business_day) + " · " + scopeSubtitle(data))}</p>
              </div>
            </div>
            {goalsOff ? (
              <p className="od-empty">{c.goals.unavailable}</p>
            ) : (
              <div className="od-table-wrap">
                <table className="od-table od-table--goals">
                  <thead>
                    <tr>
                      <th scope="col">{c.goals.columns.rep}</th>
                      <th scope="col">Calls</th>
                      <th scope="col">{c.goals.columns.progress}</th>
                      <th scope="col">{c.goals.columns.remaining}</th>
                      <th scope="col">Overdue</th>
                      <th scope="col"><span className="od-sr-only">{c.goals.columns.action}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownRows === null && failed ? (
                      <tr>
                        <td colSpan={6} className="od-empty">
                          {t.unavailable}
                        </td>
                      </tr>
                    ) : shownRows === null ? (
                      [0, 1, 2].map((index) => (
                        <tr key={index}>
                          <td colSpan={6}>
                            <SkeletonLine />
                          </td>
                        </tr>
                      ))
                    ) : shownRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="od-empty">
                          {c.goals.empty}
                        </td>
                      </tr>
                    ) : (
                      shownRows.map((row) => <GoalRow key={row.agent_id} row={row} workflow={workflow} />)
                    )}
                  </tbody>
                </table>
              </div>
            )}
            <details className="od-card__foot"><summary>How calls count</summary>
              {c.goals.footnote}
              {otherFoot && !agent ? <span data-testid="goals-other-footnote">{` ${otherFoot}`}</span> : null}
              {goals?.other_callers && goals.other_callers.agents > 0 && !agent ? (
                <span data-testid="goals-other-callers">{` ${c.goals.otherCallers(goals.other_callers.confirmed + goals.other_callers.awaiting_confirmation, goals.other_callers.agents)}`}</span>
              ) : null}
            </details>
          </section>
          <div className="od-jumps">
            <button className="od-card" onClick={() => jump(true)}><DeskIcon name="pool" />Shared pool
              <span>{pool ? `${pool.team_due ?? "—"} due · ${pool.team_completed ?? "—"} completed` : "Team"}</span><DeskIcon name="right" /></button>
            <button className="od-card" onClick={() => jump(false)}><DeskIcon name="assign" />Unassigned
              <span data-testid="card-overdue-unassigned">{unassignedText ?? "—"}</span>Assign <DeskIcon name="arrow" /></button>
          </div>
          {capabilities.role_capabilities.includes("daily_operations_access") && <OperationsStrip />}
          <section className="od-card" id="od-attention" aria-labelledby="od-attention-title" data-testid="leads-needing-attention">
            <div className="od-card__head">
              <h2 id="od-attention-title" className="od-card__title">{c.attention.title}</h2>
              <Link className="od-linkbutton" href={url.hrefWith({ view: "my", agent: queueAgent, unassigned: unassigned ? "true" : null, workflow, day: null })}>Work queue <DeskIcon name="arrow" /></Link>
            </div>
            <div className="od-filterbar">
              <SearchBox value={q} placeholder={c.search} onSearch={(value) => url.update({ q: value })} />
              <DeskSelect label={c.leadFilter} value={workflow}
                options={Object.entries(deskCopy.my.tabs).map(([value, label]) => ({ value, label: value === "pool" ? "Shared pool" : label }))}
                onChange={(value) => url.update({ workflow: value === "all" ? null : value, assigned: value === "pool" && unassigned ? "all" : url.get("assigned"), unassigned: value === "pool" ? null : url.get("unassigned") })} />
              <DeskSelect label="Assignment" value={assigned} options={workflow === "pool" ? ownerOptions.slice(0, -1) : ownerOptions}
                onChange={(value) => url.update({ assigned: value, unassigned: null })} />
              <QueueFilters url={url} />
              <SortControl url={url} />
            </div>
            {workflow === "pool" && <><PoolWorkload summary={pool} assigned={Boolean(queueAgent)} />
              <p className="od-queue__note">Rep selection changes assigned counts. Everyone sees the shared leads.</p></>}
            {Boolean(attentionError) && <ReadFailure inset what={deskCopy.readErrors.queue} error={attentionError} staleAsOf={attentionQueue.first?.as_of} onRetry={() => void attentionQueue.query.refetch()} />}
            {!!attentionQueue.first?.counts.projection_pending && <p className="od-queue__note">{deskCopy.my.pendingCount(attentionQueue.first.counts.projection_pending)}</p>}
            {!!attentionQueue.first?.counts.excluded_unknown_move_date && <p className="od-queue__note">{deskCopy.my.excludedUnknown(attentionQueue.first.counts.excluded_unknown_move_date)}</p>}
            {!cadenceOn ? (
              <p className="od-empty">{c.attention.unavailable}</p>
            ) : (
              <div className="od-table-wrap">
                <table className="od-table od-table--attention">
                  <thead>
                    <tr>
                      <th scope="col">Lead</th>
                      <th scope="col">{c.attention.columns.owner}</th>
                      <th scope="col">{c.attention.columns.priority}</th>
                      <th scope="col">Next action</th>
                      <th scope="col">{c.attention.columns.move}</th>
                      <th scope="col">{c.attention.columns.last}</th>
                      <th scope="col"><span className="od-sr-only">{c.attention.columns.action}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {Boolean(attentionError) && !attentionRows?.length ? (
                      <tr>
                        <td colSpan={7} className="od-empty">{t.unavailable}</td>
                      </tr>
                    ) : attentionRows === null ? (
                      [0, 1, 2].map((index) => (
                        <tr key={index}>
                          <td colSpan={7}>
                            <SkeletonLine />
                          </td>
                        </tr>
                      ))
                    ) : attentionRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="od-empty">
                          {c.attention.empty}
                        </td>
                      </tr>
                    ) : (
                      attentionRows.map((row) => (
                        <AttentionRow key={row.subject_id} row={row} asOf={attentionQueue.first?.as_of ?? asOf} relativeNow={now} selected={row.subject_id === lead} onSelect={(id) => url.update({ lead: id })} />
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
            {attentionQueue.query.hasNextPage && <div className="od-queue__more">
              <button className="od-button" disabled={attentionQueue.query.isFetchingNextPage} onClick={() => void attentionQueue.query.fetchNextPage()}>Load more</button>
            </div>}
          </section>
          </>}
        </div>
      </div>
      {lead && !attentionQueue.revoked && !performance ? (
        <Selection drawer queue={attentionQueue} url={url}>
          <LeadPanel
            subjectId={lead}
            commands={capabilities.permitted_commands}
            cadenceSummary={capabilities.cadence_summary}
            reps={reps}
            onRevoked={() => url.update({ lead: null }, { replace: true })}
          />
        </Selection>
      ) : null}
    </>
  );
}

