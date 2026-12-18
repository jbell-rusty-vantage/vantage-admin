"use client";
/**
 * The Harbor Blue compact booking row (VANTAGE-ADMIN-SPRINT-LEDGER, Linked workspace): customer and job number,
 * status with the book date, binder and deposit (refund once cancelled), and the agents with the merchant. Evidence
 * (stored lead, match rule, Master Booked sync, Master Sheet verdict) runs under the columns; the row opens the full
 * booking, and Record cancellation, the lead, the timeline and Edit stay one menu away.
 */
import type { KeyboardEvent, MouseEvent } from "react";
import { verdictChip } from "@/components/leads/lead-card-model";
import { stringValue } from "@/components/operational/operational-helpers";
import { leadHref } from "@/components/operational/record-href";
import { EvidenceChip, OverflowMenu, Pill, cx } from "@/components/ui/crm/primitives";
import { getRecordId, type AdminRecord, type SheetContainsItem } from "@/lib/api/admin";
import { buildJobTimelineHref } from "@/lib/api/jobNumberTimeline";
import {
  agentShares,
  binderPill,
  bookDateText,
  bookingEvidence,
  bookingName,
  bookingRefund,
  bookingSourceText,
  bookingStatus,
  canRecordCancellation,
  isCancelledBooking,
  moneyText,
  recordCancellationHref,
  storedLead,
} from "./booking-card-model";
import { BOOKINGS_COPY } from "./bookings-copy";

const stop = (event: MouseEvent | KeyboardEvent) => event.stopPropagation();

export function BookingRowHeader({ selectMode }: { selectMode?: boolean }) {
  const c = BOOKINGS_COPY.row.columns;
  return (
    <div className={cx("crm-row crm-row--labels crm-booking-row", selectMode && "crm-row--select")} aria-hidden="true">
      {selectMode ? <span /> : null}
      <span>{c.customer}</span>
      <span>{c.status}</span>
      <span>{c.money}</span>
      <span>{c.team}</span>
      <span />
    </div>
  );
}

export function BookingRow({
  item,
  active = false,
  selectMode = false,
  selected = false,
  onToggleSelect,
  verdict,
  onOpen,
  now,
}: {
  item: AdminRecord;
  active?: boolean;
  selectMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string, checked: boolean) => void;
  verdict?: SheetContainsItem | null;
  onOpen?: (item: AdminRecord, panel?: string) => void;
  now?: Date;
}) {
  const copy = BOOKINGS_COPY;
  const r = copy.row;
  const id = getRecordId(item);
  const cancelled = isCancelledBooking(item);
  const name = bookingName(item);
  const status = bookingStatus(item, now);
  const binder = binderPill(item);
  const source = bookingSourceText(item);
  const job = stringValue(item.job_no);
  const shares = agentShares(item);
  const refund = bookingRefund(item);
  const merchant = stringValue(item.merchant);
  const lead = storedLead(item);
  const timeline = job ? buildJobTimelineHref({ job }) : null;
  const chip = verdict ? verdictChip(verdict) : null;
  const evidence = bookingEvidence(item).filter(entry => !verdict || entry.key !== "sheet");
  if (!verdict) evidence.push({key:"check",state:"none",text:evidence.some(e=>e.key==="sheet") ? "Not checked" : "No saved write status · Not checked"});

  const open = () => {
    if (selectMode) onToggleSelect?.(id, !selected);
    else onOpen?.(item);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      open();
    }
  };

  const menu = [
    ...(canRecordCancellation(item) ? [{ key: "cancel", label: copy.actions.recordCancellation, href: recordCancellationHref(id) }] : []),
    ...(cancelled ? [{ key: "cancellation", label: copy.card.viewCancellation, onClick: () => onOpen?.(item, "cancellation") }] : []),
    ...(lead ? [{ key: "lead", label: copy.actions.openLead, href: leadHref(lead.kind, lead.id) }] : []),
    ...(timeline ? [{ key: "timeline", label: copy.actions.timeline, href: timeline }] : []),
    ...(job ? [{ key: "copy", label: copy.actions.copyJob, onClick: () => void navigator.clipboard?.writeText(job) }] : []),
    { key: "edit", label: copy.actions.edit, onClick: () => onOpen?.(item, "production") },
  ];

  return (
    <article
      className={cx("crm-row crm-booking-row", selectMode && "crm-row--select")}
      tabIndex={0}
      aria-label={name}
      data-testid="booking-card"
      data-booking-id={id}
      data-cancelled={cancelled ? "true" : undefined}
      data-selected={active || (selectMode && selected) ? "true" : undefined}
      onClick={open}
      onKeyDown={onKeyDown}
    >
      {selectMode ? (
        <label className="crm-row__check" onClick={stop}>
          <input type="checkbox" checked={selected} onChange={(event) => onToggleSelect?.(id, event.target.checked)} aria-label={copy.card.selectLabel(name)} />
        </label>
      ) : null}
      <span className="crm-row__cell">
        <b>{name}</b>
        <small>{[job ? `#${job}` : r.noJob, source].filter(Boolean).join(" · ")}</small>
      </span>
      <span className="crm-row__cell">
        <span className="crm-row__inline">
          <Pill variant={status.variant}>{status.label}</Pill>
          {binder ? <Pill variant="purple">{binder}</Pill> : null}
        </span>
        <small>
          {copy.card.booked} {bookDateText(item, now)}
        </small>
      </span>
      <span className="crm-row__cell">
        <b className={cx(cancelled && "crm-row__struck")}>{moneyText(item.total_binder_amount)}</b>
        <small>{cancelled ? r.refund(refund === null ? "—" : moneyText(refund)) : r.deposit(moneyText(item.deposit_amount))}</small>
      </span>
      <span className="crm-row__cell">
        <span>{shares.length ? shares.map((share) => share.name).join(" · ") : <span className="crm-row__quiet">{r.noAgent}</span>}</span>
        <small>{merchant ?? r.noMerchant}</small>
      </span>
      <span className="crm-row__menu" onClick={stop} onKeyDown={stop}>
        <OverflowMenu label={`${copy.actions.more}: ${name}`} items={menu} />
      </span>
      {evidence.length || chip ? (
        <span className="crm-row__evidence">
          {evidence.map((entry) => (
            <EvidenceChip key={entry.key} state={entry.state} title={entry.title}>
              {entry.text}
            </EvidenceChip>
          ))}
          {chip ? (
            <EvidenceChip state={chip.state} title={chip.title}>
              {chip.text}
            </EvidenceChip>
          ) : null}
        </span>
      ) : null}
    </article>
  );
}
