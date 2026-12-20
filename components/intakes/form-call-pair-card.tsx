"use client";
/**
 * Form–Call sibling pair (Owner 2026-12-19; server `docs/knowledge/lead-lifecycle/form-call-siblings.md`).
 *
 * - `PairFormCard`: the Finish booking subject when the case has `form_call_pair`. The original Form is credited by
 *   default; "Use a different lead" and "No lead" stay available.
 * - `MoveToOriginalFormButton`: for a booking already filed on the Call, moves it to the original Form (Owner-only,
 *   one Idempotency-Key per attempt). Used on the intake review and on both lead records.
 */
import Link from "next/link";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { leadHref } from "@/components/operational/record-href";
import { formatPhone } from "@/components/ui/crm/format";
import { Pill } from "@/components/ui/crm/primitives";
import { moveBookingToOriginalForm, type CaseFormCallPair } from "@/lib/api/granotLifecycle";
import { useAttempt } from "./no-action-panel";
import { PAIR_COPY } from "./to-finish-copy";

export function PairFormCard({
  pair,
  bookedJob,
  onUseOther,
  onNoLead,
  canSearch,
  disabled = false,
}: {
  pair: CaseFormCallPair;
  bookedJob: string;
  onUseOther: () => void;
  onNoLead: () => void;
  canSearch: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="bf-subject" data-testid="finish-booking-pair" data-kind="pair_form" data-jobs-differ={pair.jobs_differ}>
      <div className="bf-subject__head">
        <span className="bf-subject__name">{PAIR_COPY.title}</span>
        <Pill variant={pair.jobs_differ ? "amber" : "green"}>{pair.jobs_differ ? PAIR_COPY.secondJob : PAIR_COPY.sameJob}</Pill>
      </div>
      <div className="bf-subject__facts">
        <span>
          <Link href={leadHref("form", pair.form.lead_id)}>{PAIR_COPY.formFacts(pair.form.name, formatPhone(pair.form.phone_number))}</Link>
        </span>
        <span>{PAIR_COPY.jobs(pair.form.job_no, pair.call.job_no, bookedJob)}</span>
        <span>
          <Link href={leadHref("call", pair.call.lead_id)}>Call lead</Link>
        </span>
      </div>
      <small>{PAIR_COPY.why}</small>
      <small>{PAIR_COPY.effect}</small>
      <div className="bf-subject__choices">
        {canSearch ? (
          <button type="button" className="crm-button crm-button--quiet crm-button--sm" disabled={disabled} onClick={onUseOther} data-testid="finish-pair-use-other">
            {PAIR_COPY.useOther}
          </button>
        ) : null}
        <button type="button" className="crm-button crm-button--quiet crm-button--sm" disabled={disabled} onClick={onNoLead} data-testid="finish-no-lead">
          No lead
        </button>
      </div>
    </div>
  );
}

export function MoveToOriginalFormButton({
  bookingId,
  bookingRevision,
  onMoved,
}: {
  bookingId: string;
  bookingRevision: number;
  onMoved?: () => void | Promise<void>;
}) {
  const queryClient = useQueryClient();
  const attempt = useAttempt();
  const [reason, setReason] = useState("");
  const [state, setState] = useState<"idle" | "moving" | "moved">("idle");
  const [error, setError] = useState<string | null>(null);
  const trimmed = reason.trim();
  const reasonOk = !trimmed || (trimmed.length >= 10 && trimmed.length <= 500);
  const move = async () => {
    const body = { expected_booking_revision: bookingRevision, ...(trimmed ? { reason: trimmed } : {}) };
    setState("moving");
    setError(null);
    try {
      await moveBookingToOriginalForm(bookingId, body, attempt.keyFor(JSON.stringify([bookingId, body])));
      attempt.clear();
      setState("moved");
      await queryClient.invalidateQueries();
      await onMoved?.();
    } catch (failure) {
      setState("idle");
      setError(failure instanceof Error ? failure.message : PAIR_COPY.moveFailed);
    }
  };
  if (state === "moved") return <p role="status" data-testid="move-to-original-form-done">{PAIR_COPY.moved}</p>;
  return (
    <div className="bf-note bf-note--amber" data-testid="move-to-original-form">
      <p>
        <b>{PAIR_COPY.movedTitle}</b>
      </p>
      <p>{PAIR_COPY.movedHint}</p>
      <label className="bf-field">
        <span className="bf-field__label">{PAIR_COPY.moveReason}</span>
        <input className="crm-input" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
      {error ? <small role="alert">{error}</small> : null}
      <button
        type="button"
        className="crm-button crm-button--primary crm-button--sm"
        disabled={state === "moving" || !reasonOk}
        onClick={() => void move()}
      >
        {state === "moving" ? PAIR_COPY.moving : PAIR_COPY.move}
      </button>
    </div>
  );
}
