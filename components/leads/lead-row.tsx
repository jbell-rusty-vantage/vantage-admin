"use client";
/**
 * The Harbor Blue compact lead row (VANTAGE-ADMIN-SPRINT-LEDGER, Linked workspace): five columns that open the full
 * record. Lead and job number, Granot priority with the booked or cancelled tag, move and estimate, the lead's own
 * SMS evidence with the rep, and when it arrived from which source. Evidence (Master Sheet verdict, Granot contact
 * differs, hidden, duplicate) runs under the columns. Book, Hide, Mark bad and the timeline stay one menu away.
 */
import type { KeyboardEvent, MouseEvent } from "react";
import { X } from "lucide-react";
import { formatSourceDisplay } from "@/components/operational/operational-columns";
import { stringValue } from "@/components/operational/operational-helpers";
import { formatAbsolute, formatRelative, formatShortDate } from "@/components/ui/crm/format";
import { EvidenceChip, OverflowMenu, cx } from "@/components/ui/crm/primitives";
import { getRecordId, type SheetContainsItem } from "@/lib/api/admin";
import { buildJobTimelineHref } from "@/lib/api/jobNumberTimeline";
import type { LeadItem } from "@/lib/api/leads";
import {
  bookHref,
  canBook,
  estimateText,
  leadContactWarning,
  isBadLead,
  isBooked,
  isCancelled,
  isDuplicate,
  leadName,
  leadSmsEvidence,
  priorityLabel,
  routeText,
  sourceCompanyText,
  verdictChip,
} from "./lead-card-model";
import { LEADS_COPY } from "./leads-copy";

const stop = (event: MouseEvent | KeyboardEvent) => event.stopPropagation();

/** The column labels above the rows (hidden on phones, where each row stacks). */
export function LeadRowHeader({ selectMode }: { selectMode?: boolean }) {
  const c = LEADS_COPY.row.columns;
  return (
    <div className={cx("crm-row crm-row--labels crm-lead-row", selectMode && "crm-row--select")} aria-hidden="true">
      {selectMode ? <span /> : null}
      <span>{c.lead}</span>
      <span>{c.priority}</span>
      <span className="crm-lead-row__move">{c.move}</span>
      <span>{c.sms}</span>
      <span className="crm-row__end">{c.received}</span>
      <span />
    </div>
  );
}

export function LeadRow({
  item,
  active = false,
  granularityLabelByKey,
  companyLabelBySlug,
  selectMode = false,
  selected = false,
  onToggleSelect,
  verdict,
  onOpen,
  onToggleHidden,
  onMarkBad,
  now,
}: {
  item: LeadItem;
  active?: boolean;
  granularityLabelByKey?: ReadonlyMap<string, string>;
  companyLabelBySlug?: ReadonlyMap<string, string>;
  selectMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string, checked: boolean) => void;
  verdict?: SheetContainsItem | null;
  onOpen?: (item: LeadItem) => void;
  onToggleHidden?: (item: LeadItem) => void;
  onMarkBad?: (item: LeadItem) => void;
  now?: Date;
}) {
  const r = LEADS_COPY.row;
  const id = getRecordId(item);
  const kind = item.__kind;
  const contactWarning = leadContactWarning(item);
  const name = leadName(item);
  const job = stringValue(item.job_no);
  const priority = priorityLabel(item.granot_priority);
  const route = routeText(item);
  const estimate = estimateText(item);
  const company = sourceCompanyText(item, companyLabelBySlug);
  const feed = formatSourceDisplay(item, item.source_company, granularityLabelByKey);
  const source = company && feed && feed !== "-" && feed !== company ? `${company} › ${feed}` : feed !== "-" ? feed : (company ?? "");
  const agentName = stringValue(item.receiver_agent_name_snapshot);
  const sms = leadSmsEvidence(item);
  const duplicate = isDuplicate(item);
  const chip = verdict ? verdictChip(verdict) : null;
  const timeline = job ? buildJobTimelineHref({ job }) : null;
  const evidence = [
    chip ? (
      <EvidenceChip key="verdict" state={chip.state} title={chip.title}>
        {chip.text}
      </EvidenceChip>
    ) : null,
    contactWarning ? (
      <EvidenceChip key="granot" state="warn">
        {contactWarning}
      </EvidenceChip>
    ) : null,
    item.no_sync === true ? (
      <EvidenceChip key="hidden" state="none">
        {LEADS_COPY.card.hidden}
      </EvidenceChip>
    ) : null,
    duplicate ? (
      <EvidenceChip key="duplicate" state="none">
        {LEADS_COPY.card.duplicate}
      </EvidenceChip>
    ) : null,
  ].filter(Boolean);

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
    { key: "open", label: LEADS_COPY.cardActions.open, onClick: () => onOpen?.(item) },
    ...(canBook(item) ? [{ key: "book", label: LEADS_COPY.cardActions.book, href: bookHref(kind, item) }] : []),
    ...(kind === "form" && !duplicate && onMarkBad ? [{ key: "bad", label: LEADS_COPY.cardActions.markBad, onClick: () => onMarkBad(item) }] : []),
    ...(onToggleHidden
      ? [{ key: "hide", label: item.no_sync === true ? LEADS_COPY.cardActions.unhide : LEADS_COPY.cardActions.hide, onClick: () => onToggleHidden(item) }]
      : []),
    ...(timeline ? [{ key: "timeline", label: LEADS_COPY.cardActions.timeline, href: timeline }] : []),
  ];

  return (
    <article
      className={cx("crm-row crm-lead-row", selectMode && "crm-row--select")}
      tabIndex={0}
      aria-label={name}
      data-testid="lead-card"
      data-lead-id={id}
      data-kind={kind}
      data-selected={active || (selectMode && selected) ? "true" : undefined}
      onClick={open}
      onKeyDown={onKeyDown}
    >
      {selectMode ? (
        <label className="crm-row__check" onClick={stop}>
          <input type="checkbox" checked={selected} onChange={(event) => onToggleSelect?.(id, event.target.checked)} aria-label={`Select ${name}`} />
        </label>
      ) : null}
      <span className="crm-row__cell">
        <b>{name}</b>
        <small>
          {job ? `#${job}` : r.noJob} · {r.kind[kind]}
        </small>
      </span>
      <span className="crm-row__cell">
        {priority ? <span className="crm-prio">{priority}</span> : <small className="crm-row__quiet">{r.noPriority}</small>}
        {isCancelled(item) ? (
          <span className="crm-booktag crm-booktag--void" title={r.cancelledTitle}>
            <X aria-hidden="true" />
            <s>{r.cancelledBooking}</s>
          </span>
        ) : isBooked(item) ? (
          <span className="crm-booktag">{r.booked}</span>
        ) : isBadLead(item) ? (
          <span className="crm-booktag crm-booktag--void">{LEADS_COPY.card.status.bad}</span>
        ) : null}
      </span>
      <span className="crm-row__cell crm-lead-row__move">
        <span>{route ?? <span className="crm-row__quiet">{r.noRoute}</span>}</span>
        <small>
          {item.move_date ? formatShortDate(item.move_date, now) : r.noDate} · {estimate ?? LEADS_COPY.card.noEstimate}
        </small>
      </span>
      <span className="crm-row__cell">
        <span className={cx("crm-sms", `crm-sms--${sms.key}`)}>{sms.label}</span>
        <small>{agentName ?? LEADS_COPY.card.unassigned}</small>
      </span>
      <span className="crm-row__cell crm-row__end">
        <span title={formatAbsolute(item.timestamp)}>{formatRelative(item.timestamp, now)}</span>
        <small>{source || "—"}</small>
      </span>
      <span className="crm-row__menu" onClick={stop} onKeyDown={stop}>
        <OverflowMenu label={`${LEADS_COPY.cardActions.more}: ${name}`} items={menu} />
      </span>
      {evidence.length ? <span className="crm-row__evidence">{evidence}</span> : null}
    </article>
  );
}
