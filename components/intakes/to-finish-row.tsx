"use client";
/**
 * The Harbor Blue compact row for a booking to finish or a Granot review (Linked Bookings mockup, To finish and
 * Granot reviews tabs): Customer · Move · Granot · Vantage, and the next step (Finish booking or Review). Evidence
 * (two possible customers, referral) runs under the columns; the job timeline and Copy job sit in the menu. A review
 * row also offers No action, which closes the case in place; with no booking yet it warns and needs a reason. Cards stay available through the density toggle.
 */
import type { KeyboardEvent, MouseEvent } from "react";
import { formatAbsolute } from "@/components/ui/crm/format";
import { EvidenceChip, OverflowMenu, cx } from "@/components/ui/crm/primitives";
import { finishModeOf, granotAgeLine, moneyText, possibleCustomerCount } from "@/lib/api/bookingsToFinish";
import type { GranotLifecycleCaseListItem } from "@/lib/api/granotLifecycle";
import { buildJobTimelineHref } from "@/lib/api/jobNumberTimeline";
import { NoActionPanel } from "./no-action-panel";
import { FINISH_SHEET_COPY, TO_FINISH_COPY } from "./to-finish-copy";

const stop = (event: MouseEvent | KeyboardEvent) => event.stopPropagation();

export const TO_FINISH_ROW_COPY = {
  columns: { customer: "Customer", move: "Move", granot: "Granot", vantage: "Vantage" },
  noBooking: "No booking yet",
  bookingExists: "Booking on file",
  saved: (binder: string, deposit: string) => `${binder} binder · ${deposit} deposit`,
  closeNoAction: "Close with no action",
  referralBooking: "Referral · no lead",
  finishBooking: "Finish booking",
  review: "Review",
  noMove: "Move not sent",
  estimate: (amount: string) => `Estimate ${amount}`,
  pickup: (date: string) => `Pickup ${date}`,
  more: (job: string) => `More actions for job ${job}`,
} as const;

export function ToFinishRowHeader() {
  const c = TO_FINISH_ROW_COPY.columns;
  return (
    <div className="crm-row crm-row--labels tf-row" aria-hidden="true">
      <span>{c.customer}</span>
      <span>{c.move}</span>
      <span>{c.granot}</span>
      <span>{c.vantage}</span>
      <span />
    </div>
  );
}

/** "Miami, FL → Raleigh, NC" and the pickup line, from the case file summary when it arrived. */
export function rowMove(item: Pick<GranotLifecycleCaseListItem, "case_file_summary">): { route: string; pickup: string } {
  const summary = item.case_file_summary;
  const origin = summary?.origin?.trim();
  const destination = summary?.destination?.trim();
  const route = origin && destination ? `${origin} → ${destination}` : (origin ?? destination ?? "");
  const pickup = summary?.pickup ? TO_FINISH_ROW_COPY.pickup(String(summary.pickup).slice(0, 10)) : "";
  return { route, pickup };
}

export function ToFinishRow({
  item,
  active = false,
  onOpen,
  now,
  noActionOpen = false,
  commandsEnabled = false,
  onToggleNoAction,
  onNoActionDone,
  invalidate,
  saved,
}: {
  item: GranotLifecycleCaseListItem;
  /** A review row: the saved official booking's amounts, compared with what Granot sent. */
  saved?: { binder: number; deposit: number } | null;
  active?: boolean;
  onOpen?: (item: GranotLifecycleCaseListItem) => void;
  now?: Date;
  noActionOpen?: boolean;
  commandsEnabled?: boolean;
  onToggleNoAction?: (item: GranotLifecycleCaseListItem) => void;
  onNoActionDone?: (item: GranotLifecycleCaseListItem, message: string) => void;
  invalidate?: (item: GranotLifecycleCaseListItem) => Promise<void>;
}) {
  const r = TO_FINISH_ROW_COPY;
  const mode = finishModeOf(item.mode);
  const name = item.customer_label || TO_FINISH_COPY.customerFallback;
  const move = rowMove(item);
  const estimate = moneyText(item.case_file_summary?.total_estimate);
  const twoCustomers = mode === "create" && possibleCustomerCount(item) >= 2;
  const timeline = item.job_no ? buildJobTimelineHref({ job: item.job_no }) : null;
  const source = item.source.label ?? item.source.id ?? "";
  const open = () => onOpen?.(item);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      open();
    }
  };
  const menu = [
    ...(timeline ? [{ key: "timeline", label: TO_FINISH_COPY.openTimeline, href: timeline }] : []),
    ...(item.job_no ? [{ key: "copy", label: "Copy job #", onClick: () => void navigator.clipboard?.writeText(item.job_no) }] : []),
    { key: "no-action", label: mode === "review" ? r.closeNoAction : FINISH_SHEET_COPY.unfiled, onClick: () => onToggleNoAction?.(item) },
  ];

  return (
    <article
      className="crm-row tf-row"
      tabIndex={0}
      aria-label={`${name}, job ${item.job_no}`}
      data-testid="to-finish-row"
      data-case-id={item.case_id}
      data-mode={mode}
      data-selected={active ? "true" : undefined}
      onClick={open}
      onKeyDown={onKeyDown}
    >
      <span className="crm-row__cell">
        <b>{name}</b>
        <small>{[`#${item.job_no}`, source].filter(Boolean).join(" · ")}</small>
      </span>
      <span className="crm-row__cell">
        <span className={cx(!move.route && "crm-row__quiet")}>{move.route || r.noMove}</span>
        {move.pickup ? <small>{move.pickup}</small> : null}
      </span>
      <span className="crm-row__cell">
        <span title={formatAbsolute(item.last_evidence_at)}>{granotAgeLine(item, now?.getTime())}</span>
        {estimate ? <small>{r.estimate(estimate)}</small> : null}
      </span>
      <span className="crm-row__cell tf-row__next">
        <small>
          {mode === "review" && saved
            ? r.saved(moneyText(saved.binder), moneyText(saved.deposit))
            : mode === "review" ? r.bookingExists : mode === "referral" ? r.referralBooking : r.noBooking}
        </small>
        <button type="button" className="crm-button crm-button--primary crm-button--sm" onClick={(event) => { stop(event); open(); }}>
          {mode === "review" ? r.review : r.finishBooking} →
        </button>
      </span>
      <span className="crm-row__menu" onClick={stop} onKeyDown={stop}>
        <OverflowMenu label={r.more(item.job_no)} items={menu} />
      </span>
      {twoCustomers ? (
        <span className="crm-row__evidence">
          <EvidenceChip state="warn">{TO_FINISH_COPY.twoCustomers}</EvidenceChip>
        </span>
      ) : null}
      {noActionOpen ? (
        <div className="tf-row__panel" onClick={stop} onKeyDown={stop}>
          <NoActionPanel
            caseId={item.case_id}
            caseRevision={item.case_revision}
            commandsEnabled={commandsEnabled}
            unfiled={mode !== "review"}
            onFiled={(message) => onNoActionDone?.(item, message)}
            invalidate={() => invalidate?.(item) ?? Promise.resolve()}
            onCancel={() => onToggleNoAction?.(item)}
          />
        </div>
      ) : null}
    </article>
  );
}
