"use client";
/**
 * The Harbor Blue compact cancellation row (Linked Bookings mockup, Cancellations tab; ledger decision 2026-12-16):
 * the customer with the red × and struck-through Booked (the same tag the Leads rows use), job # and cancel date; the refund (0 reads "No refund", blank stays "—") with who
 * recorded it; the reason (its Owner label, or the stored text when it is not one of the seven); and the Master
 * Cancelled sheet status. The row opens the booking's page, where the Cancellation block sits; links to the booking
 * and lead stay in the menu. Cards remain one density toggle away.
 */
import type { KeyboardEvent, MouseEvent } from "react";
import { X } from "lucide-react";
import { verdictChip } from "@/components/leads/lead-card-model";
import { stringValue } from "@/components/operational/operational-helpers";
import { leadHref } from "@/components/operational/record-href";
import { EvidenceChip, OverflowMenu, cx } from "@/components/ui/crm/primitives";
import { moneyText } from "@/components/bookings/booking-card-model";
import { getRecordId, type AdminRecord, type SheetContainsItem } from "@/lib/api/admin";
import { bookingIdOf, bookingPanelHref, cancellationJob, cancellationLead, cancellationName, datesText, masterCancelledChip, populatedBooking } from "./cancellation-card-model";
import { CANCELLATIONS_COPY, reasonLabel } from "./cancellations-copy";

const stop = (event: MouseEvent | KeyboardEvent) => event.stopPropagation();

export const CANCELLATION_ROW_COPY = {
  columns: { customer: "Customer", refund: "Refund", reason: "Reason", sheet: "Sheet status" },
  noRefund: "No refund",
  booked: "Booked",
  cancelledTitle: "This booking was cancelled",
  noReason: "No reason recorded",
  recordedBy: (name: string) => `Recorded by ${name}`,
  unspecified: "Recorded by · unspecified",
  noSheet: "No saved write status",
  openBooking: "Open booking",
  openLead: "Open lead",
  copyJob: "Copy job #",
  more: (name: string) => `More actions for ${name}`,
} as const;

/** The refund as the row shows it: a stored 0 is "No refund", a missing refund is "—". */
export function refundCell(item: AdminRecord): string {
  const value = item.refund_amount;
  if (value === undefined || value === null || value === "") return "—";
  return Number(value) === 0 ? CANCELLATION_ROW_COPY.noRefund : moneyText(value);
}

export function CancellationRowHeader({ selectMode }: { selectMode?: boolean }) {
  const c = CANCELLATION_ROW_COPY.columns;
  return (
    <div className={cx("crm-row crm-row--labels crm-cancellation-row", selectMode && "crm-row--select")} aria-hidden="true">
      {selectMode ? <span /> : null}
      <span>{c.customer}</span>
      <span>{c.refund}</span>
      <span>{c.reason}</span>
      <span>{c.sheet}</span>
      <span />
    </div>
  );
}

export function CancellationRow({
  item,
  active = false,
  selectMode = false,
  selected = false,
  onToggleSelect,
  verdict,
  onOpenBooking,
  onOpenFallback,
  now,
}: {
  item: AdminRecord;
  active?: boolean;
  selectMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string, checked: boolean) => void;
  verdict?: SheetContainsItem | null;
  onOpenBooking?: (href: string) => void;
  onOpenFallback?: (item: AdminRecord) => void;
  now?: Date;
}) {
  const r = CANCELLATION_ROW_COPY;
  const id = getRecordId(item);
  const name = cancellationName(item);
  const job = cancellationJob(item);
  const bookingId = bookingIdOf(item);
  const booking = populatedBooking(item);
  const lead = cancellationLead(item);
  const by = stringValue(item.cancelled_by);
  const sheet = masterCancelledChip(item);
  const chip = verdict ? verdictChip(verdict) : null;
  const reason = reasonLabel(item.reason);
  const refund = refundCell(item);
  const open = () => {
    if (selectMode) {
      onToggleSelect?.(id, !selected);
      return;
    }
    if (bookingId && booking) onOpenBooking?.(bookingPanelHref(bookingId));
    else onOpenFallback?.(item);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      open();
    }
  };
  const menu = [
    ...(bookingId ? [{ key: "booking", label: r.openBooking, href: bookingPanelHref(bookingId) }] : []),
    ...(lead ? [{ key: "lead", label: r.openLead, href: leadHref(lead.kind, lead.id) }] : []),
    ...(job ? [{ key: "copy", label: r.copyJob, onClick: () => void navigator.clipboard?.writeText(job) }] : []),
  ];

  return (
    <article
      className={cx("crm-row crm-cancellation-row", selectMode && "crm-row--select")}
      tabIndex={0}
      aria-label={name}
      data-testid="cancellation-row"
      data-cancellation-id={id}
      data-selected={active || (selectMode && selected) ? "true" : undefined}
      onClick={open}
      onKeyDown={onKeyDown}
    >
      {selectMode ? (
        <label className="crm-row__check" onClick={stop}>
          <input type="checkbox" checked={selected} onChange={(event) => onToggleSelect?.(id, event.target.checked)} aria-label={CANCELLATIONS_COPY.card.selectLabel(name)} />
        </label>
      ) : null}
      <span className="crm-row__cell">
        <span className="crm-row__inline">
          <b>{name}</b>
          <span className="crm-booktag crm-booktag--void" title={r.cancelledTitle}>
            <X aria-hidden="true" />
            <s>{r.booked}</s>
          </span>
        </span>
        <small>{[job ? `#${job}` : "", datesText(item, now)].filter(Boolean).join(" · ")}</small>
      </span>
      <span className="crm-row__cell">
        <b data-refund={refund === r.noRefund ? "zero" : refund === "—" ? "blank" : "amount"}>{refund}</b>
        <small>{by ? r.recordedBy(by) : r.unspecified}</small>
      </span>
      <span className="crm-row__cell">
        <span className={cx(!reason && "crm-row__quiet")}>{reason ?? r.noReason}</span>
      </span>
      <span className="crm-row__cell">
        {chip ? null : sheet ? (
          <EvidenceChip state={sheet.state} title={sheet.title}>
            {sheet.text} · Not checked
          </EvidenceChip>
        ) : (
          <span className="crm-row__quiet">{r.noSheet} · Not checked</span>
        )}
        {chip ? (
          <EvidenceChip state={chip.state} title={chip.title}>
            {chip.text}
          </EvidenceChip>
        ) : null}
      </span>
      <span className="crm-row__menu" onClick={stop} onKeyDown={stop}>
        <OverflowMenu label={r.more(name)} items={menu} />
      </span>
    </article>
  );
}
