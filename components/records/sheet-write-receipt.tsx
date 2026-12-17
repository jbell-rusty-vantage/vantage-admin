"use client";
/**
 * Sheet write receipt shown after a save (booking workflows): Saved in Vantage → Sheet job created → Sheet sync in
 * process → Written. Reads `GET sheet-sync/record-status` with bounded backoff (lib/sheet-receipt.ts) and stops once
 * the write settles or five minutes pass. Verify row is an on-demand Owner check (`POST sheet-sync/contains`, one id).
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, CircleAlert, LoaderCircle, Minus, X, type LucideIcon } from "lucide-react";
import { useDashboardRole } from "@/components/layout/dashboard-role-context";
import { cx } from "@/components/ui/crm/primitives";
import {
  checkSheetContains,
  fetchRecordSheetStatus,
  type SheetContainsEntityModel,
  type SheetContainsItem,
} from "@/lib/api/admin";
import { queryKeys } from "@/lib/query/keys";
import {
  nextReceiptPoll,
  receiptView,
  RECEIPT_WATCH_WINDOW_MS,
  SHEET_RECEIPT_COPY as COPY,
  type ReceiptStepState,
  type ReceiptView,
} from "@/lib/sheet-receipt";

const STEP_ICON: Record<ReceiptStepState, LucideIcon> = { done: Check, active: LoaderCircle, failed: X, waiting: Minus };

export function SheetWriteReceipt({ entityModel, entityId }: { entityModel: SheetContainsEntityModel; entityId: string }) {
  const isOwner = useDashboardRole() === "owner";
  const [windowPassed, setWindowPassed] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setWindowPassed(true), RECEIPT_WATCH_WINDOW_MS);
    return () => window.clearTimeout(timer);
  }, [entityId]);

  const status = useQuery({
    queryKey: queryKeys.sheetSync.recordStatus(entityModel, entityId),
    queryFn: () => fetchRecordSheetStatus(entityModel, entityId),
    refetchInterval: (query) => nextReceiptPoll(query.state.data?.stage, query.state.dataUpdateCount, windowPassed) ?? false,
    refetchIntervalInBackground: false,
  });

  const verify = useMutation({
    mutationFn: () => checkSheetContains({ entity_model: entityModel, ids: [entityId] }),
  });

  return (
    <SheetWriteReceiptView
      view={receiptView(status.data, windowPassed)}
      jobId={status.data?.job?.id ?? null}
      readFailed={status.isError && !status.data}
      onCheckAgain={() => {
        setWindowPassed(false);
        void status.refetch();
      }}
      canVerify={isOwner && status.data?.stage === "written"}
      onVerify={() => verify.mutate()}
      verifying={verify.isPending}
      verifyFailed={verify.isError}
      verdict={verify.data?.items[0] ?? null}
    />
  );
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
        {jobId ? <span className="sheet-receipt__job">{COPY.job(jobId)}</span> : null}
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
      {view.rows.length ? (
        <ul className="sheet-receipt__rows">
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

