"use client";
/**
 * Sheet write receipt shown after a save: Saved in Vantage → Sheet job created → Sheet sync in process → Written.
 * When the save named its jobs (`save`, from the write's `sheet_sync`), it follows exactly those jobs through
 * `GET sheet-sync/job-status` and lists every record they write (Booking · Lead · Cancellation rows). Otherwise it
 * follows the record through `GET sheet-sync/record-status`. Both poll with bounded backoff (lib/sheet-receipt.ts)
 * and stop once the write settles or five minutes pass. Verify row is an on-demand Owner check
 * (`POST sheet-sync/verify`, one id) that never re-runs the write.
 */
import { useEffect, useState } from "react";
import { FieldProof, useFieldCheck } from "./field-proof";
import { useQuery } from "@tanstack/react-query";
import { Check, CircleAlert, LoaderCircle, Minus, X, type LucideIcon } from "lucide-react";
import { useDashboardRole } from "@/components/layout/dashboard-role-context";
import { cx } from "@/components/ui/crm/primitives";
import {
  fetchRecordSheetStatus,
  fetchSheetJobStatuses,
  type SheetContainsEntityModel,
  type SheetContainsItem,
} from "@/lib/api/admin";
import { saveSheetSyncOf, type SaveSheetSync } from "@/lib/api/saveSheetSync";
import { queryKeys } from "@/lib/query/keys";
import {
  combinedStage,
  followsSaveJobs,
  nextReceiptPoll,
  receiptView,
  saveReceiptView,
  RECEIPT_WATCH_WINDOW_MS,
  SHEET_RECEIPT_COPY as COPY,
  type ReceiptStepState,
  type ReceiptView,
} from "@/lib/sheet-receipt";

const STEP_ICON: Record<ReceiptStepState, LucideIcon> = { done: Check, active: LoaderCircle, failed: X, waiting: Minus };

export function SheetWriteReceipt({
  entityModel,
  entityId,
  save,
}: {
  /** The saved record; optional only when `save` names the jobs (a delete leaves no record to follow). */
  entityModel?: SheetContainsEntityModel;
  entityId?: string;
  /** The jobs the save answered with; without it the receipt follows the record. */
  save?: SaveSheetSync;
}) {
  const isOwner = useDashboardRole() === "owner";
  const [windowPassed, setWindowPassed] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setWindowPassed(true), RECEIPT_WATCH_WINDOW_MS);
    return () => window.clearTimeout(timer);
  }, [entityId]);

  const bySave = followsSaveJobs(save);
  const jobIds = bySave ? save.jobs.map((job) => job.job_id) : [];
  const jobs = useQuery({
    queryKey: queryKeys.sheetSync.jobStatus(jobIds),
    queryFn: () => fetchSheetJobStatuses(jobIds),
    enabled: bySave && save.mode === "queued" && jobIds.length > 0,
    refetchInterval: (query) => {
      const read = query.state.data;
      const stage = read ? combinedStage(jobIds.map((id) => read.jobs.find((job) => job.id === id)?.stage ?? "not_tracked")) : undefined;
      return nextReceiptPoll(read?.mode === "queued" ? stage : read ? "not_tracked" : undefined, query.state.dataUpdateCount, windowPassed) ?? false;
    },
    refetchIntervalInBackground: false,
  });
  // The record's own status: the receipt itself when the save named no jobs, or the rows of a retired job.
  const hasRecord = Boolean(entityModel && entityId);
  const needsRecord = hasRecord && (!bySave || Boolean(jobs.data?.missing.length));
  const status = useQuery({
    queryKey: queryKeys.sheetSync.recordStatus(entityModel ?? "", entityId ?? ""),
    queryFn: () => fetchRecordSheetStatus(entityModel!, entityId!),
    enabled: needsRecord,
    refetchInterval: (query) =>
      bySave ? false : (nextReceiptPoll(query.state.data?.stage, query.state.dataUpdateCount, windowPassed) ?? false),
    refetchIntervalInBackground: false,
  });

  const verify = useFieldCheck(entityModel,entityId);

  const view = bySave ? saveReceiptView(save, jobs.data, windowPassed, status.data) : receiptView(status.data, windowPassed);
  const active = bySave ? jobs : status;
  const jobLabel = bySave ? (jobIds.length > 1 ? COPY.jobs(jobIds.length) : (jobIds[0] ?? null)) : (status.data?.job?.id ?? null);
  return (
    <SheetWriteReceiptView
      view={view}
      jobId={jobLabel}
      readFailed={active.isError && !active.data}
      onCheckAgain={() => {
        setWindowPassed(false);
        void active.refetch();
      }}
      canVerify={isOwner && hasRecord}
      onVerify={() => verify.mutate()}
      verifying={verify.isPending}
      verifyFailed={verify.isError}
      verdict={isOwner ? verify.item ?? null : null}
    />
  );
}

/**
 * The receipt for any save whose answer may name its sheet jobs (a write helper result, see
 * `saveSheetSyncOf`). `record` is the saved record to fall back to when the answer names none; with neither,
 * nothing renders. The Verify row target is the record, else the save's first job's record.
 */
export function SaveSheetReceipt({
  result,
  record,
}: {
  result: unknown;
  record?: { entityModel: SheetContainsEntityModel; entityId: string } | null;
}) {
  const save = saveSheetSyncOf(result);
  const target = record ?? (save?.jobs[0] && !save.jobs[0].resource.startsWith("delete_")
    ? { entityModel: save.jobs[0].entity_model, entityId: save.jobs[0].entity_id }
    : null);
  if (!target && !followsSaveJobs(save)) return null;
  return <SheetWriteReceipt save={save} entityModel={target?.entityModel} entityId={target?.entityId} />;
}

/** Stateless markup so render tests can cover every stage without a query client. */
export function SheetWriteReceiptView({
  view,
  jobId,
  readFailed = false,
  onCheckAgain,
  canVerify = false,
  onVerify,
  verifying = false,
  verifyFailed = false,
  verdict = null,
}: {
  view: ReceiptView;
  jobId: string | null;
  readFailed?: boolean;
  onCheckAgain?: () => void;
  canVerify?: boolean;
  onVerify?: () => void;
  verifying?: boolean;
  verifyFailed?: boolean;
  verdict?: SheetContainsItem | null;
}) {
  const settledUnknown = view.tone === "amber";
  return (
    <section className={cx("sheet-receipt", `sheet-receipt--${view.tone}`)} aria-label={COPY.title} data-testid="sheet-write-receipt">
      <div className="sheet-receipt__head">
        <div>
          <b role="status">{view.headline}</b>
          <small>{readFailed ? COPY.readFailed : view.detail}</small>
        </div>
        {jobId ? <span className="sheet-receipt__job">{/^[a-f\d]{24}$/i.test(jobId) ? COPY.job(jobId) : jobId}</span> : null}
      </div>
      <ol className="sheet-receipt__steps">
        {view.steps.map((step) => {
          const Icon = STEP_ICON[step.state];
          return (
            <li key={step.key} className={`sheet-receipt__step sheet-receipt__step--${step.state}`} data-state={step.state}>
              <Icon aria-hidden="true" />
              <span>{step.label}</span>
            </li>
          );
        })}
      </ol>
      {view.notes?.length ? (
        <p className="sheet-receipt__notes">
          {view.notes.map((note) => (
            <span key={note}>{note}</span>
          ))}
        </p>
      ) : null}
      {view.rows.length && !verdict?.live ? (
        <ul className="sheet-receipt__rows" aria-label="Saved write positions">
          {view.rows.map((row) => (
            <li key={row}>{row}</li>
          ))}
        </ul>
      ) : null}
      {verdict ? <VerdictLines item={verdict} /> : null}
      {verifyFailed ? <small className="sheet-receipt__warn">{COPY.verifyFailed}</small> : null}
      {canVerify || settledUnknown || readFailed ? (
        <div className="sheet-receipt__actions">
          {canVerify ? (
            <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={onVerify} disabled={verifying}>
              {verifying ? COPY.verifying : COPY.verify}
            </button>
          ) : null}
          {settledUnknown || readFailed ? (
            <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={onCheckAgain}>
              {COPY.checkAgain}
            </button>
          ) : null}
          {canVerify ? <small>{COPY.verifyNote}</small> : null}
        </div>
      ) : null}
    </section>
  );
}

function VerdictLines({ item }: { item: SheetContainsItem }) {
  if(item.live) return <FieldProof live={item.live} />;
  const found = item.verdict === "found";
  return (
    <div className={cx("sheet-receipt__verdict", found ? "is-found" : "is-missing")}>
      {found ? <Check aria-hidden="true" /> : item.verdict === "wrong_tab" ? <CircleAlert aria-hidden="true" /> : <X aria-hidden="true" />}
      <span>
        {item.found.length
          ? item.found.map((location) => `${location.workbook} → ${location.tab_name} · Row ${location.row_number.toLocaleString("en-US")}`).join(" · ")
          : item.missing_expected_tabs.length
            ? `Not found in ${item.missing_expected_tabs.join(", ")}`
            : "Not found"}
      </span>
    </div>
  );
}

