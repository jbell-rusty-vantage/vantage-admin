"use client";
/**
 * My outreach (ADM-4; SPECIFICATION §6.1, references/sales-rep-desk.webp). The Rep's default frame; an Owner or
 * Manager opens it for one rep with `agent=<id>` (P09a). M1 part first: the horizontal goal card (`GET /rep-days`).
 * Then the queue (`GET /queue`, server-filtered, server-sorted, cursor-paged) and the selected-lead panel.
 *
 * The headline is today's goal across all eligible work, independent of the queue's search, tab or move date (§6.3).
 * Selection is `lead=<subject_id>` in the URL; a lead that leaves the filtered list stays selected and says so.
 * A failed `GET /rep-days`, `GET /team` (rep list) or queue read is said in words, never left as a skeleton (ADM-0).
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUpDown, Info, Users } from "lucide-react";
import { DeskIcon } from "../desk-icons";
import { Workspace } from "./workspace";
import type { SalesOutreachCapabilitiesDto, SalesOutreachQueueRowDto, SalesOutreachRepDayDto } from "@/lib/api/salesOutreach";
import { isSalesOutreachApiError } from "@/lib/api/salesOutreach";
import { useQueue, useRepDays, useTeam } from "../data/use-desk-reads";
import { useDeskUrl } from "../data/use-desk-url";
import { deskViewHref, type MovePreset } from "../data/desk-url";
import type { DeskViewer } from "../shell/desk-shell";
import {
  absoluteTime,
  businessDateLabel,
  callsTodayText,
  cadenceMetricText,
  channelStatus,
  goalCoverageNote,
  goalScopeCounts,
  leadAgeText,
  moveDateRange,
  nyDate,
  otherOutboundTitle,
  rowIssue,
  percentText,
  interactionText,
  moveDateText,
  repZeroActivityTitle,
  verificationNote,
  jobLabel,
} from "../lib/format";
import { useDeskNow } from "../data/use-desk-now";
import { deskCopy } from "../outreach-desk-copy";
import { DeskCount, useChangeFlash, useOwnGoalReached } from "../live-motion";
import { OwnGoalToast } from "../own-goal-toast";
import { CopyJobButton, DeskHeader, DeskSelect, FreshnessChips, ReadFailure, SearchBox, SkeletonLine, Track } from "../primitives";
import { BinderCard } from "./binder-card";
import { LeadPanel, type RepOption } from "./lead-panel";
import { PoolStatus, PoolWorkload } from "./pool-status";
import { QueueFilters, SortControl } from "./sort-guide";

const c = deskCopy.my;
const t = deskCopy.text;

type Tab = "all" | "new" | "quoted" | "other" | "pool";
type WorkState = "needs_contact" | "all_active";
type SortValue = "urgency" | "lead_received" | "last_interaction" | "move_date";

function GoalCard({
  rep,
  loaded,
  failure,
  goalMetricsEnabled,
  businessDay,
  isToday,
  ownGoalToast = false,
}: {
  rep: SalesOutreachRepDayDto | null;
  /** The read answered (a missing row then means no goal row today, not loading). */
  loaded: boolean;
  /** Said in place of the skeleton when the read failed with nothing cached. */
  failure: ReactNode;
  goalMetricsEnabled: boolean;
  businessDay: string | null;
  isToday: boolean;
  /** The signed-in Rep's own desk: celebrate a live goal crossing here (Owner/Manager get the dashboard toast). */
  ownGoalToast?: boolean;
}) {
  const hasGoal = rep?.goal_state === "goal";
  const pct = rep ? percentText(rep.progress) : null;
  const scope = rep?.count_scope === "eligible_new_quoted" ? deskCopy.team.goals.scopeEligible : deskCopy.team.goals.scopeAll;
  // Both counts ("97 outbound · 12 to enrolled Leads", C1b) and capture coverage in words (partial vs unknown).
  const scopes = rep ? goalScopeCounts(rep) : null;
  const coverage = rep ? goalCoverageNote(rep.coverage) : null;
  const flash = useChangeFlash(rep ? `${rep.actual_confirmed}|${rep.goal_reached}` : null);
  const celebrate = useOwnGoalReached({ agentId: ownGoalToast ? (rep?.agent_id ?? null) : null, businessDay, isToday, reached: rep?.goal_reached });
  // The rep's cadence counts at `as_of` (Leads, call attempts, SMS sends); unavailable shows "—" with the reason.
  const metric = (value: SalesOutreachRepDayDto["overdue_leads"] | SalesOutreachRepDayDto["calls_due_today"] | null, label: string, tone: string) => {
    const shown = value ? cadenceMetricText(value) : null;
    const text = shown?.available ? shown.text : "—";
    return (
      <div className="od-goal__metric" title={shown?.reason ?? (shown?.available ? undefined : c.metricUnavailable)}>
        <span className={`od-goal__metric-value ${text === "—" ? "od-text-muted" : tone}`}>{text}</span>
        <span className="od-goal__metric-label"><DeskIcon name={label === c.overdue ? "overdue" : label === c.callsDue ? "quoted" : "text"} />{label}</span>
      </div>
    );
  };
  return (
    <>
    {celebrate && rep ? <OwnGoalToast actual={rep.actual_confirmed} goal={rep.goal} /> : null}
        <section className={flash ? "od-card od-goal od-flash" : "od-card od-goal"} aria-labelledby="od-goal-title" data-testid="goal-card">
      <div className="od-goal__main">
        <h2 id="od-goal-title" className="od-goal__title"><DeskIcon name="call" />{isToday || !businessDay ? "Calls today" : c.goalTitleFor(businessDateLabel(businessDay))}
          {rep && goalMetricsEnabled && <button className="od-count-info" aria-label="Call counts" popoverTarget="od-count-details"><DeskIcon name="info" size={15} /></button>}
        </h2>
        {!goalMetricsEnabled ? <p>{deskCopy.team.goals.unavailable}</p> : rep ? <>
          <strong title={repZeroActivityTitle(rep)}><DeskCount value={rep.actual_confirmed} />{hasGoal && <small> / {rep.goal ?? "—"}</small>}</strong>
          {hasGoal && <Track progress={rep.progress} done={rep.goal_reached === true} label={c.goalTitle} />}
          {rep.actual_awaiting_confirmation ? <span className="od-text-amber">{rep.actual_awaiting_confirmation} unconfirmed</span> : null}
          {coverage && <p className="od-text-amber" title={coverage.title}>{coverage.text}</p>}
          <div className="od-pop" id="od-count-details" popover="auto">
            <h3>Call counts</h3>
            <p>{scope} · {pct ?? t.pending}</p>
            <p data-testid="goal-scope-counts" title={scopes?.title}>{scopes?.text}</p>
            {rep.other_outbound.count ? <p data-testid="goal-other-outbound" title={otherOutboundTitle(rep.other_outbound, rep.count_scope)}>{deskCopy.team.cards.otherOutbound(String(rep.other_outbound.count))}</p> : null}
          </div>
        </> : loaded ? c.noGoal : !failure && <SkeletonLine />}
        {failure}
      </div>
      <div className="od-goal__metric">
        <span><DeskIcon name="goal" /> Remaining</span>
        <strong>{!goalMetricsEnabled || !rep ? "—" : hasGoal ? rep.goal_reached ? "Met" : rep.remaining ?? "Pending" : rep.goal_label ?? c.noGoal}</strong>
      </div>
      <div className="od-goal__metrics">
        {metric(rep?.overdue_leads ?? null, c.overdue, "od-text-red")}
        {metric(rep?.calls_due_today ?? null, c.callsDue, "od-text-amber")}
        {metric(rep?.sms_due_today ?? null, c.smsDue, "od-text-green")}
      </div>
    </section>
    </>
  );
}

export function QueueRow({
  row,
  asOf,
  relativeNow,
  selected,
  onSelect,
  onMove,
}: {
  row: SalesOutreachQueueRowDto;
  asOf: string;
  relativeNow: string;
  selected: boolean;
  onSelect: (id: string) => void;
  onMove: (from: HTMLTableRowElement, step: 1 | -1) => void;
}) {
  const issue = rowIssue(row, asOf);
  const callNote = verificationNote(row.call, asOf);
  const sms = channelStatus(row.sms, asOf, "sms");
  const toneClass = (tone: string) => (tone === "red" ? "od-text-red" : tone === "amber" ? "od-text-amber" : tone === "green" ? "od-text-green" : "od-text-muted");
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
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          onMove(event.currentTarget, event.key === "ArrowDown" ? 1 : -1);
        }
      }}
    >
      <td>
        <strong>{row.name}</strong>
        <span className="od-cell__sub od-job">{jobLabel(row.job_no, row.subject_status !== "review")} · {moveDateText(row.move_date, relativeNow)}</span>
        <span className="od-cell__sub od-extra" title={absoluteTime(row.received_at)}>{row.phone} · {leadAgeText(row, asOf)}</span>
        {row.pool && <span className="od-cell__sub">{row.assigned_agent_name ? `Assigned to ${row.assigned_agent_name}` : "Unassigned"}</span>}
      </td>
      <td>
        {row.pool ? <PoolStatus pool={row.pool} asOf={asOf} /> : <>
          <span className={`od-issue od-issue--${issue.tone}`} title={issue.title}>{issue.text}</span>
          {callNote && <span className="od-cell__sub od-text-amber" data-testid="call-not-yet-verified" title={callNote.title}>{callNote.text}</span>}
          <span className="od-cell__sub od-extra">{callsTodayText(row.call)} · <span className={toneClass(sms.tone)} title={sms.title}>{sms.text}</span></span>
        </>}
      </td>
      <td className="od-text-muted" title={absoluteTime(row.last_interaction_at)}>{interactionText(row.last_interaction_at, relativeNow)}</td>
      <td>
        <div className="od-row-actions">
          <CopyJobButton jobNo={row.job_pending ? null : row.job_no} />
        </div>
      </td>
    </tr>
  );
}

export function MyView({ viewer, capabilities }: { viewer: DeskViewer; capabilities: SalesOutreachCapabilitiesDto }) {
  const url = useDeskUrl(viewer.role);
  const coordinator = viewer.role !== "rep";
  const agent = coordinator ? url.get("agent") : null;
  const unassigned = coordinator && url.get("unassigned") === "true";
  const day = url.get("day");
  const tab = (url.get("workflow") ?? "new") as Tab;
  const work = (url.get("state") ?? "needs_contact") as WorkState;
  const q = url.get("q");
  const sort = (url.get("sort") ?? "lead_received") as SortValue;
  const direction = (url.get("direction") ?? (sort === "lead_received" ? "desc" : "asc")) as "asc" | "desc";
  const move = url.get("move") as MovePreset | null;
  const lead = url.get("lead");

  const repDays = useRepDays(day, agent, !coordinator || Boolean(agent));
  const team = useTeam(day, coordinator);
  const asOf = repDays.data?.as_of ?? team.data?.as_of ?? capabilities.as_of;
  const now = useDeskNow(asOf);
  const today = nyDate(asOf);
  const rep = repDays.data?.reps?.[0] ?? null;
  const teamRow = agent ? (team.data?.daily_call_goals?.find((row) => row.agent_id === agent) ?? null) : null;
  const reps: RepOption[] = useMemo(
    () => (team.data?.daily_call_goals ?? []).map((row) => ({ id: row.agent_id, name: row.agent_name ?? t.unknownRep })),
    [team.data],
  );
  const repName = rep?.agent_name ?? teamRow?.agent_name ?? null;

  const cadenceOn = capabilities.controls.cadence_shadow_enabled || capabilities.controls.cadence_enforcement_enabled;
  const queue = useQueue(
    {
      agent_id: agent,
      unassigned: tab !== "pool" && unassigned,
      queue_scope: tab === "pool" ? "pool" : null,
      workflow: tab === "all" || tab === "pool" ? null : tab,
      state: work,
      search: q,
      sort,
      direction: sort === "urgency" ? null : sort === "move_date" ? "asc" : direction,
      priority: url.get("priority"),
      ...moveDateRange(move, today),
      ...(!move ? { move_date_from: url.get("move_from"), move_date_to: url.get("move_to"), move_date_unknown: url.get("move_unknown") as "include" | "exclude" | "only" | null } : {}),
    },
    cadenceOn,
  );
  const queueError = queue.query.error;
  const queueUnavailable = !cadenceOn || (isSalesOutreachApiError(queueError) && queueError.unavailable);
  // A failed queue read (other than 503, which reads "unavailable") is said, never shown as an empty list.
  const queueFailed = Boolean(queueError) && !queueUnavailable;
  const rows = queue.rows;
  const first = queue.first;

  // Select the first row on the first load only (the reference's selected row), without a history entry. Once any lead
  // has been selected, a cleared selection (revoked by a reassignment, or closed) stays cleared.
  const autoSelected = useRef(false);
  useEffect(() => {
    if (lead) {
      autoSelected.current = true;
      return;
    }
    if (!autoSelected.current && rows.length > 0) {
      autoSelected.current = true;
      if (matchMedia("(max-width: 920px)").matches) return;
      url.update({ lead: rows[0]!.subject_id }, { replace: true });
    }
  }, [lead, rows, url]);

  const [announce, setAnnounce] = useState("");
  const lastCount = useRef<number | null>(null);
  useEffect(() => {
    if (lastCount.current !== null && lastCount.current !== rows.length) setAnnounce(`${deskCopy.live.updated}: ${rows.length}`);
    lastCount.current = rows.length;
  }, [rows.length]);

  const moveFocus = (from: HTMLTableRowElement, step: 1 | -1) => {
    const target = (step === 1 ? from.nextElementSibling : from.previousElementSibling) as HTMLTableRowElement | null;
    target?.focus();
  };

  const title = coordinator ? (agent ? deskCopy.titles.myInspecting(repName ?? t.unknownRep) : "Work queue") : deskCopy.titles.my;
  const freshness = repDays.data?.freshness ?? team.data?.freshness;
  const isToday = repDays.data?.is_today ?? true;

  return (
    <Workspace queue={queue} url={url} detail={lead && (
      <LeadPanel subjectId={lead} commands={capabilities.permitted_commands} cadenceSummary={capabilities.cadence_summary}
        reps={coordinator ? reps : null} onRevoked={() => url.update({ lead: null }, { replace: true })} />
    )} intro={<>
        <div className="od-topbar">Outreach Desk <DeskIcon name="right" size={14} />{coordinator ? "Work queue" : "My work"}<FreshnessChips freshness={first?.freshness ?? freshness} /></div>
        <DeskHeader title={title}
          subtitle={!isToday ? "Historical goal · Queue, overdue, duties and binder are live" : null}
          right={<>
            {coordinator && <>
              <Link className="od-linkbutton" href={deskViewHref("team")}><DeskIcon name="back" />{c.backToTeam}</Link>
              <DeskSelect icon={Users} label={deskCopy.team.allReps} value={unassigned ? "unassigned" : agent ?? ""}
                options={[{ value: "", label: deskCopy.team.allReps }, ...reps.map((option) => ({ value: option.id, label: option.name })), ...(tab === "pool" ? [] : [{ value: "unassigned", label: "Unassigned" }])]}
                onChange={(value) => url.update({ agent: value === "unassigned" ? null : value, unassigned: value === "unassigned" ? "true" : null, lead: null })} />
            </>}
            {(!coordinator || agent) && <BinderCard key={agent ?? "self"} agentId={agent} available={capabilities.deployed_reads.includes("rep_metrics")} />}
          </>}
        />
        {coordinator && team.error && <ReadFailure what={deskCopy.readErrors.reps} error={team.error} onRetry={() => void team.refetch()} testId="team-read-error" />}
        {!coordinator || agent ? (
          <GoalCard
            rep={rep}
            loaded={Boolean(repDays.data)}
            failure={
              repDays.error ? (
                <ReadFailure inset what={deskCopy.readErrors.goal} error={repDays.error} staleAsOf={repDays.data?.as_of ?? null} onRetry={() => void repDays.refetch()} testId="goal-read-error" />
              ) : null
            }
            goalMetricsEnabled={repDays.data ? repDays.data.goal_metrics_enabled : capabilities.controls.goal_metrics_enabled}
            businessDay={repDays.data?.business_day ?? null}
            isToday={isToday}
            ownGoalToast={!coordinator}
          />
        ) : null}

        {tab === "pool" && <PoolWorkload summary={first?.pool_summary} assigned={!coordinator || Boolean(agent)} />}
        <div className="od-tabs" role="tablist" aria-label={c.tabsLabel}>
              {(["all", "new", "quoted", "other", "pool"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  className="od-tab"
                  onClick={() => url.update({ workflow: value === "new" ? null : value, unassigned: value === "pool" ? null : url.get("unassigned"), lead: null })}
                >
                  {value === "pool" ? "Shared pool" : value === "all" ? "All" : c.tabs[value]}
                </button>
              ))}
            </div>
            {tab === "pool" && <p className="od-queue__note">Shared across assignments, including unassigned leads. One verified call completes the duty for everyone.</p>}
            <div className="od-filterbar">
              <SearchBox value={q} placeholder={c.search} onSearch={(value) => url.update({ q: value })} />
              <QueueFilters url={url} />
            </div>
          </>}>
            <section className="od-card od-queue" aria-labelledby="od-queue-title" data-testid="queue">
              <div className="od-card__head">
                <h2 id="od-queue-title" className="od-card__title">{c.queueTitle}</h2>
                <SortControl url={url} />
              </div>
              {first?.counts.projection_pending ? (
                <p className="od-queue__note">
                  <Info aria-hidden="true" width={14} height={14} /> {c.pendingCount(first.counts.projection_pending)}
                </p>
              ) : null}
              {first?.counts.excluded_unknown_move_date ? (
                <p className="od-queue__note od-text-amber">
                  <Info aria-hidden="true" width={14} height={14} /> {c.excludedUnknown(first.counts.excluded_unknown_move_date)}
                </p>
              ) : null}
              {queueFailed ? (
                <ReadFailure
                  inset
                  what={deskCopy.readErrors.queue}
                  error={queueError}
                  staleAsOf={rows.length ? (first?.as_of ?? null) : null}
                  onRetry={() => void queue.query.refetch()}
                  testId="queue-read-error"
                />
              ) : null}
              {queueUnavailable ? (
                <p className="od-empty">{c.queueUnavailable}</p>
              ) : (
                <div className="od-table-wrap">
                  <table className="od-table od-table--queue">
                    <thead>
                      <tr>
                        <th scope="col">Lead</th>
                        <th scope="col">Next action</th>
                        <th scope="col">Last contact</th>
                        <th scope="col">{c.columns.copy}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {queue.query.isPending ? (
                        [0, 1, 2, 3].map((index) => (
                          <tr key={index}>
                            <td colSpan={4}>
                              <SkeletonLine />
                            </td>
                          </tr>
                        ))
                      ) : rows.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="od-empty">
                            {queueFailed ? t.unavailable : work === "needs_contact" && !q && !url.get("priority") && !move && !url.get("move_from") && !url.get("move_to") && !url.get("move_unknown") ? c.emptyNeeds : c.empty}
                          </td>
                        </tr>
                      ) : (
                        rows.map((row) => (
                          <QueueRow
                            key={row.subject_id}
                            row={row}
                            asOf={first?.as_of ?? asOf}
                            relativeNow={now}
                            selected={row.subject_id === lead}
                            onSelect={(id) => url.update({ lead: id })}
                            onMove={moveFocus}
                          />
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
              {queue.query.hasNextPage ? (
                <div className="od-queue__more">
                  <button type="button" className="od-button od-button--quiet" disabled={queue.query.isFetchingNextPage} onClick={() => void queue.query.fetchNextPage()}>
                    <ArrowUpDown aria-hidden="true" />
                    {c.loadMore}
                  </button>
                </div>
              ) : null}
            </section>
        <p className="od-sr-only" aria-live="polite">{announce}</p>
    </Workspace>
  );
}
