"use client";
/**
 * Bookings → Sheet queue: the read-only view of the sheet-sync outbox (chunk 7). Waiting · Failed · Written, one
 * bounded page at a time, each job with what it writes, its state, its record, attempts and times. No retry or
 * other control (Owner, December 17); a failure is a state, never raw error text.
 */
import { useDashboardRole } from "../layout/dashboard-role-context";
import { FieldProof, useFieldCheck } from "../records/field-proof";
import Link from "next/link";
import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useUrlState } from "@/components/records";
import { formatRelative } from "@/components/ui/crm/format";
import { EvidenceChip, Notice, PageHeader, ReadFailure, Segmented, SkeletonLine, cx } from "@/components/ui/crm/primitives";
import { fetchSheetQueue, type SheetQueueJob, type SheetQueueRead, type SheetQueueView } from "@/lib/api/admin";
import { queryKeys } from "@/lib/query/keys";
import { CircleAlert } from "lucide-react";
import { parseQueuePage, parseQueueView, queueCountText, queueJobRecordHref, queueJobState, queueJobWrites, SHEET_QUEUE_COPY } from "./sheet-queue-model";

type QueueUrl = { view: SheetQueueView; page: number };
const urlUpdate = (patch: Partial<QueueUrl>) => {
  const out: Record<string, string | null> = {};
  if ("view" in patch) out.view = patch.view === "awaiting" ? null : (patch.view ?? null);
  if ("page" in patch) out.page = patch.page && patch.page > 1 ? String(patch.page) : null;
  return out;
};

/** One job as a row: what it writes · state · record · attempts · times. Pure over props for the render tests. */
export function SheetQueueRow({ job, now }: { job: SheetQueueJob; now?: Date }) {
  const c = SHEET_QUEUE_COPY;
  const owner = useDashboardRole()==="owner";
  const state = queueJobState(job);
  const href = queueJobRecordHref(job);
  const when = (value: string | null) => (value ? formatRelative(value, now) : null);
  return (
    <div className="crm-row crm-sheet-queue-row" data-testid="sheet-queue-row" data-stage={job.stage}>
      <span className="crm-row__cell">
        <b>{queueJobWrites(job)}</b>
        <small>{job.entity_model}</small>
      </span>
      <span className="crm-row__cell">
        <EvidenceChip state={state.tone}>{state.label}</EvidenceChip>
      </span>
      <span className="crm-row__cell">
        {href ? (
          <Link className="crm-link" href={href}>
            {c.openRecord} →
          </Link>
        ) : (
          <span className="crm-row__quiet">{job.removal ? c.removed : c.noRecordPage}</span>
        )}
        {href && owner && <QueueCheck job={job} />}
      </span>
      <span className="crm-row__cell">
        <span>{c.attempts(job.attempts)}</span>
      </span>
      <span className="crm-row__cell">
        {when(job.created_at) ? <small>{c.queued(when(job.created_at)!)}</small> : null}
        {job.stage === "failed" && when(job.last_error_at) ? <small>{c.failedAt(when(job.last_error_at)!)}</small> : when(job.updated_at) ? <small>{c.updated(when(job.updated_at)!)}</small> : null}
      </span>
    </div>
  );
}

/** The queue body for a read (pure, so the render tests cover it without a query client). */
export function SheetQueueBody({ read, view, now }: { read: SheetQueueRead; view: SheetQueueView; now?: Date }) {
  const c = SHEET_QUEUE_COPY;
  if (read.mode !== "queued") return <Notice icon={CircleAlert} tone="amber" title={c.notTracked} />;
  if (!read.items.length) return <p className="crm-subtitle" data-testid="sheet-queue-empty">{c.empty[view]}</p>;
  return (
    <div className="crm-rowlist" data-density="compact" data-testid="sheet-queue-list">
      <div className="crm-row crm-row--labels crm-sheet-queue-row" aria-hidden="true">
        <span>{c.columns.what}</span>
        <span>{c.columns.state}</span>
        <span>{c.columns.record}</span>
        <span>{c.columns.attempts}</span>
        <span>{c.columns.times}</span>
      </div>
      {read.items.map((job) => (
        <SheetQueueRow key={job.id} job={job} now={now} />
      ))}
    </div>
  );
}

function QueueCheck({job}:{job:SheetQueueJob}){
  const proof=useFieldCheck(job.entity_model,job.entity_id);
  return <div>
    <button type="button" className="crm-link" disabled={proof.isPending} onClick={()=>proof.mutate()}>{proof.isPending?"Checking…":proof.item?"Verify again":"Verify fields"}</button>
    {proof.isError && <small role="alert">Check unavailable</small>}
    {proof.item?.live && <FieldProof live={proof.item.live}/>}
  </div>;
}

export function SheetQueuePage() {
  const c = SHEET_QUEUE_COPY;
  const searchParams = useSearchParams();
  const state = useMemo<QueueUrl>(() => ({ view: parseQueueView(searchParams?.get("view")), page: parseQueuePage(searchParams?.get("page")) }), [searchParams]);
  const update = useUrlState<Partial<QueueUrl>>(urlUpdate);
  const query = useQuery({
    queryKey: queryKeys.sheetSync.queue(state.view, state.page),
    queryFn: () => fetchSheetQueue(state.view, state.page),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });
  const read = query.data;
  const approx = new Set(read?.approximate_counts ?? []);
  const views: SheetQueueView[] = ["awaiting", "failed", ...(read?.counts.stuck != null ? ["stuck" as const] : []), "synced"];
  return (
    <div className="crm-page" style={{ padding: 0 }} data-testid="sheet-queue-page">
      <PageHeader title={c.title} subtitle={c.subtitle} />
      <Segmented<SheetQueueView>
        label="Sheet queue view"
        value={state.view}
        onChange={(view) => update({ view, page: 1 })}
        options={views.map((view) => ({ value: view, label: `${c.views[view]}${read ? ` · ${queueCountText(read.counts[view]!, approx.has(view))}` : ""}` }))}
      />
      {state.view === "failed" && read && read.counts.failed > 0 ? <p className="crm-subtitle">{c.failureNote}</p> : null}
      {query.isError ? <ReadFailure what={c.loadFailed} error={query.error} onRetry={() => void query.refetch()} /> : null}
      {query.isLoading ? <SkeletonLine width="100%" height={120} /> : null}
      {read ? <SheetQueueBody read={read} view={state.view} /> : null}
      {read && (state.page > 1 || read.has_next_page) ? (
        <div className={cx("crm-sheet-queue-pager")}>
          <button type="button" className="crm-button crm-button--quiet crm-button--sm" disabled={state.page <= 1} onClick={() => update({ page: state.page - 1 })}>
            ← {c.newer}
          </button>
          <span>{c.page(state.page)}</span>
          <button type="button" className="crm-button crm-button--quiet crm-button--sm" disabled={!read.has_next_page || state.page >= 40} onClick={() => update({ page: state.page + 1 })}>
            {c.older} →
          </button>
        </div>
      ) : null}
    </div>
  );
}
