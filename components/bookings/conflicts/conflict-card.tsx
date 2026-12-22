"use client";
/** One conflict: what disagrees in a sentence, the three sides, the fix and Keep as is. Pure over its props. */
import { useState } from "react";
import Link from "next/link";
import { CopyJobButton, cx, formatMoney, formatRelative, Pill, type PillVariant } from "@/components/ui/crm";
import type { BookingConflict } from "@/lib/api/bookingConflicts";
import { conflictCustomer, conflictFacts, conflictFix, conflictSentence } from "./conflicts-model";
import { CONFLICTS_COPY as COPY, KIND_LABEL } from "./conflicts-copy";

const SEVERITY_PILL: Record<BookingConflict["severity"], PillVariant> = { money: "red", check: "amber", info: "gray" };

export function ConflictCard({ conflict, pending = false, onKeep, onUndo }: {
  conflict: BookingConflict;
  pending?: boolean;
  onKeep: (note: string) => void;
  onUndo: () => void;
}) {
  const [keeping, setKeeping] = useState(false);
  const [note, setNote] = useState("");
  const { vantage, owner } = conflict.sides;
  const fix = conflict.state === "open" ? conflictFix(conflict) : null;
  const facts = conflictFacts(conflict);
  const noteId = `keep-${conflict._id}`;
  const cell = (value: string | null, side: object | null) => (value || (side ? "—" : <span className="cf-none">{COPY.noRecord}</span>));
  return (
    <article className="crm-card cf-card" data-testid="conflict-card" data-conflict={conflict._id}>
      <header className="cf-head">
        <Pill variant={SEVERITY_PILL[conflict.severity]}>{KIND_LABEL[conflict.kind]}</Pill>
        <h2 className="cf-name">{conflictCustomer(conflict)}</h2>
        {conflict.job ? <span className="cf-job">{COPY.job(conflict.job)} <CopyJobButton jobNo={conflict.job} compact /></span> : null}
        {conflict.amount_at_stake > 0 ? (
          <span className="cf-stake">
            <small>{COPY.atStake}</small> {formatMoney(conflict.amount_at_stake, { cents: true })}
          </span>
        ) : null}
      </header>
      <p className="cf-says">{conflictSentence(conflict)}</p>
      <div className="crm-table-wrap">
        <table className="crm-table cf-table">
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">{KIND_LABEL[conflict.kind]}</span></th>
              <th scope="col">{COPY.columns.vantage}</th>
              <th scope="col">{COPY.columns.granot}</th>
              <th scope="col">{COPY.columns.owner}{owner ? <small> · {COPY.sheetRows(owner.rows)}</small> : null}</th>
            </tr>
          </thead>
          <tbody>
            {facts.map((fact) => (
              <tr key={fact.key} className={cx(fact.differs && "cf-differs")}>
                <th scope="row">{COPY.facts[fact.key]}</th>
                <td>{cell(fact.vantage, vantage)}</td>
                <td>{cell(fact.granot, conflict.sides.granot)}</td>
                <td>{cell(fact.owner, owner)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {conflict.dismissal && conflict.state === "dismissed" ? (
        <p className="cf-kept">
          {COPY.keptBy(conflict.dismissal.by.label, formatRelative(conflict.dismissal.at))}
          {conflict.dismissal.note ? `: ${conflict.dismissal.note}` : ""}
        </p>
      ) : null}
      {keeping ? (
        <form className="cf-keep" onSubmit={(event) => { event.preventDefault(); onKeep(note); }}>
          <label htmlFor={noteId}>{COPY.keepNote}</label>
          <input id={noteId} className="crm-input" maxLength={500} value={note} autoFocus onChange={(event) => setNote(event.target.value)} />
          <small>{COPY.keepHint}</small>
          <div className="cf-actions">
            <button type="submit" className="crm-button crm-button--primary crm-button--sm" disabled={pending}>{COPY.keepConfirm}</button>
            <button type="button" className="crm-button crm-button--quiet crm-button--sm" disabled={pending} onClick={() => setKeeping(false)}>{COPY.cancel}</button>
          </div>
        </form>
      ) : (
        <div className="cf-actions">
          {fix ? <Link className="crm-button crm-button--primary crm-button--sm" href={fix.href} data-testid="conflict-fix">{fix.label}</Link> : null}
          {vantage ? <Link className="crm-button crm-button--quiet crm-button--sm" href={`/bookings/${encodeURIComponent(vantage.booking_id)}`}>{COPY.openBooking}</Link> : null}
          {conflict.state === "open" ? (
            <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={() => setKeeping(true)} data-testid="conflict-keep">{COPY.keep}</button>
          ) : null}
          {conflict.state === "dismissed" ? (
            <button type="button" className="crm-button crm-button--quiet crm-button--sm" disabled={pending} onClick={onUndo}>{COPY.undo}</button>
          ) : null}
        </div>
      )}
    </article>
  );
}
