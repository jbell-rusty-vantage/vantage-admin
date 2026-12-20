"use client";
/**
 * Finish a booking from Granot (Booking workflows mockup, "Booking intake → Booking"): one drawer, 1 · Details →
 * 2 · Review → 3 · Receipt, in Harbor Blue with the shared `.bf-*` pieces. The rules live in finish-booking-model.ts.
 *
 * - Details: the Granot reference card ("Reference only"), the linked lead with Change Lead (side panel, full screen
 *   on phones) and No lead, "Different job number · Explain the match" when needed, then the official fields typed
 *   by staff. Nothing is pre-filled from Granot; a review starts from the saved official booking.
 * - Review: every value and the split in cents. Filing keeps one Idempotency-Key per body (`useAttempt`), sends the
 *   `expected_case_revision` lock, and shows the 409 copy when the case moved on (the case reloads underneath).
 * - Receipt: `SheetWriteReceipt` follows the jobs the save queued.
 * The draft survives Change Lead and going back from Review. Chunk 5 adds the review-mode differences here.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { useMatchedLead } from "@/components/granot-lifecycle/use-matched-lead";
import { candidateLeadName } from "@/components/granot-lifecycle/candidate-lead-facts";
import { leadHref, recordHref } from "@/components/operational/record-href";
import { BookingFlowNote, BookingFlowProgress, BookingFlowReview } from "@/components/records/booking-flow";
import { RecordDrawer } from "@/components/records";
import { SheetWriteReceipt } from "@/components/records/sheet-write-receipt";
import { formatPhone } from "@/components/ui/crm/format";
import { CrmSelect, EvidenceChip, Notice, Pill, ReadFailure, SkeletonLine } from "@/components/ui/crm/primitives";
import {
  confirmGranotBooking,
  createGranotReferralBooking,
  fetchBookingIntakeCreatingObservation,
  fetchGranotLifecycleCase,
  fetchGranotLifecycleHealth,
  GranotLifecycleApiError,
  updateGranotBooking,
  type GranotLifecycleCaseDetail,
} from "@/lib/api/granotLifecycle";
import { contactSyncChip, finishModeOf, moneyText, rememberedMerchantId, type FinishMode } from "@/lib/api/bookingsToFinish";
import { saveSheetSyncOf, type SaveSheetSync } from "@/lib/api/saveSheetSync";
import { useCatalogOptions } from "@/lib/api/use-catalog-options";
import { OVERRIDE_REASON_MAX } from "@/components/records/lead-picker-copy";
import { invalidateGranotLifecycleCommandViews } from "@/lib/query/granotLifecycle";
import { queryKeys } from "@/lib/query/keys";
import { CaseChangeLeadPanel } from "./case-change-lead-panel";
import { MoveToOriginalFormButton, PairFormCard } from "./form-call-pair-card";
import { GranotCancellationSteps } from "./granot-cancellation-steps";
import {
  bookingChanges,
  centsText,
  confirmBookingBody,
  draftAfterLeadChoice,
  finishAllocation,
  finishReviewRows,
  finishSubject,
  initialFinishDraft,
  matchReasonNeed,
  validateFinish,
  type FinishDraft,
  type FinishSubject,
  validateUpdate,
} from "./finish-booking-model";
import { GranotMessage } from "./granot-message";
import { granotSentLine, readGranotStatement, type GranotStatement } from "./granot-statement-reading";
import { INTAKE_COMMANDS_OFF, intakeOwnerCommandConflictCopy, intakePublicCancelHref, intakeWorkbenchShowsPublicCancel } from "./intake-copy";
import { IntakeReferenceDrawers } from "./intake-reference";
import { rememberMerchant, useLastMerchant } from "./last-merchant";
import { NoActionPanel, useAttempt } from "./no-action-panel";
import { FINISH_FLOW_COPY as FLOW, FINISH_SHEET_COPY as COPY } from "./to-finish-copy";

const REFRESH_WHILE_OPEN_MS = 15_000;

/** What filing returned, for the Receipt step. */
export type FinishFiled = {
  message: string;
  bookingId?: string;
  /** Set when a Granot review recorded a cancellation: the receipt follows that cancellation's chain. */
  cancellationId?: string;
  sheetSync?: SaveSheetSync;
  lead?: { model: "FormLead" | "CallLead"; id: string };
};

export function FinishBookingSheet({ caseId, onClose }: { caseId: string; onClose: () => void }) {
  const [filed, setFiled] = useState<FinishFiled | null>(null);
  const detail = useQuery({
    queryKey: queryKeys.granotLifecycle.caseDetail(caseId),
    queryFn: () => fetchGranotLifecycleCase(caseId),
    refetchInterval: filed ? false : REFRESH_WHILE_OPEN_MS,
  });
  const data = detail.data;
  const open = data?.state === "open";
  const mode = data ? finishModeOf(data.mode) : "create";

  return (
    <RecordDrawer
      title={data ? (mode === "review" ? FLOW.reviewTitle(data.job_no) : COPY.title(data.job_no)) : COPY.titleLoading}
      onClose={onClose}
      testId="finish-booking-sheet"
      wide
    >
      <div className="crm-stack tf-sheet">
        {filed ? <FinishReceiptStep filed={filed} onClose={onClose} /> : null}
        {!filed && detail.isPending ? (
          <div className="crm-stack" aria-busy="true">
            <SkeletonLine width="60%" height={16} />
            <SkeletonLine width="90%" />
            <SkeletonLine width="75%" />
          </div>
        ) : null}
        {!filed && detail.isError ? <ReadFailure what={COPY.loadFailed} error={detail.error} onRetry={() => void detail.refetch()} inset /> : null}
        {data && !open && !filed ? (
          <Notice icon={CircleCheck} tone="gray" title={COPY.finishedTitle}>
            {COPY.finishedBody}
          </Notice>
        ) : null}
        {data && open && !filed ? <FinishForm key={data.case_id} detail={data} onFiled={setFiled} /> : null}
        {data ? (
          <details className="tf-details">
            <summary>
              {COPY.details} <span className="crm-subtitle">{COPY.detailsHint}</span>
            </summary>
            <IntakeReferenceDrawers job={data.job_no} official={data.official_current} updates={data.evidence} timeline={data.timeline} />
          </details>
        ) : null}
      </div>
    </RecordDrawer>
  );
}

/** 3 · Receipt: what was filed, the sheet write it queued, and where to go next. */
export function FinishReceiptStep({ filed, onClose }: { filed: FinishFiled; onClose: () => void }) {
  const booking = filed.bookingId ? recordHref("booked_lead", filed.bookingId) : null;
  const cancellation = filed.cancellationId ? recordHref("cancelled_lead", filed.cancellationId) : null;
  const lead = filed.lead ? leadHref(filed.lead.model === "FormLead" ? "form" : "call", filed.lead.id) : null;
  return (
    <div className="bf" data-testid="finish-booking-receipt">
      <BookingFlowProgress step="receipt" />
      <Notice icon={CircleCheck} tone="green" title={filed.message} testId="finish-booking-notice" />
      {filed.cancellationId ? (
        <SheetWriteReceipt entityModel="CancelledLead" entityId={filed.cancellationId} save={filed.sheetSync} />
      ) : filed.bookingId ? (
        <SheetWriteReceipt entityModel="BookedLead" entityId={filed.bookingId} save={filed.sheetSync} />
      ) : null}
      <div className="bf-actions">
        <div className="bf-actions__end" style={{ marginLeft: 0 }}>
          {cancellation ? (
            <Link href={cancellation} className="crm-button crm-button--quiet crm-button--sm">
              {FLOW.openCancellation}
            </Link>
          ) : null}
          {booking ? (
            <Link href={booking} className="crm-button crm-button--quiet crm-button--sm">
              {FLOW.openBooking}
            </Link>
          ) : null}
          {lead ? (
            <Link href={lead} className="crm-button crm-button--quiet crm-button--sm">
              {FLOW.openLead}
            </Link>
          ) : null}
        </div>
        <button type="button" className="crm-button crm-button--primary" onClick={onClose}>
          {COPY.done}
        </button>
      </div>
    </div>
  );
}

/** "Granot · Booked · Reference only": what Granot sent, beside (never inside) the official fields. */
export function GranotReferenceCard({
  mode,
  statement,
  raw,
  booking,
}: {
  mode: FinishMode;
  statement: GranotStatement | undefined;
  raw: unknown;
  booking: GranotLifecycleCaseDetail["official_current"]["booking"];
}) {
  const money = statement
    ? [statement.money.estimate ? `${FLOW.granotEstimate} ${statement.money.estimate}` : "", statement.money.payment ? `${FLOW.granotPayment} ${statement.money.payment}` : ""].filter(Boolean)
    : [];
  return (
    <div className="bf-note tf-granot" data-testid="finish-granot-reference">
      <div className="tf-granot__head">
        <b>{FLOW.granotTitle(statement?.whatGranotCalledIt ?? (mode === "review" ? FLOW.granotUpdate : FLOW.granotBooked))}</b>
        <small>{[statement ? granotSentLine(statement).split(" · ").slice(-1)[0] : "", FLOW.referenceOnly].filter(Boolean).join(" · ")}</small>
      </div>
      {money.length ? <p className="tf-granot__money">{money.join(" · ")}</p> : null}
      {mode === "review" && booking ? (
        <p>{FLOW.officialNow(moneyText(booking.total_binder_amount), moneyText(booking.deposit_amount))}</p>
      ) : null}
      <p>
        <small>{mode === "review" ? FLOW.editSaved : FLOW.enterOfficial}</small>
      </p>
      {statement ? <GranotMessage statement={statement} raw={raw} /> : null}
    </div>
  );
}

/** The linked lead (or Leadless, Referral, or the existing booking) with Change Lead and No lead. */
export function FinishSubjectCard({
  subject,
  booking,
  matchedBy,
  searching,
  searchFailure,
  canSearch,
  attachesSavedLead = false,
  onChangeLead,
  onNoLead,
  bookedJob = "",
  movePair,
  disabled = false,
}: {
  subject: FinishSubject;
  /** Granot's booked job, for the Form–Call pair card. */
  bookedJob?: string;
  /** A saved booking still on the Call of a Form–Call pair: offer "Move to the original Form". */
  movePair?: { booking_id: string; booking_revision: number };
  /** The saved official booking, summarised for a Granot review. */
  booking?: GranotLifecycleCaseDetail["official_current"]["booking"];
  matchedBy: "owner_chose" | "vantage_matched" | "none";
  searching: boolean;
  searchFailure?: string;
  canSearch: boolean;
  attachesSavedLead?: boolean;
  onChangeLead: () => void;
  onNoLead: () => void;
  disabled?: boolean;
}) {
  if (subject.kind === "existing" && booking) {
    const agents = booking.agent_allocations.map((row) => row.agent_name).join(" + ") || "—";
    return (
      <div className="bf-subject" data-testid="finish-booking-summary" data-kind="existing">
        <div className="bf-subject__head">
          <span className="bf-subject__name">{booking.customer_name ?? FLOW.existingTitle}</span>
          <span className="bf-subject__facts">Job #{booking.job_no ?? booking.normalized_job_no}</span>
        </div>
        <div className="bf-subject__facts">
          <span>{FLOW.summaryMoney(centsText(booking.total_binder_amount), centsText(booking.deposit_amount))}</span>
          <span>{agents}</span>
          <span>{booking.merchant}</span>
        </div>
        <small>{COPY.reviewExisting}</small>
        {movePair ? <MoveToOriginalFormButton bookingId={movePair.booking_id} bookingRevision={movePair.booking_revision} /> : null}
      </div>
    );
  }
  if (subject.kind === "pair_form") {
    return (
      <PairFormCard pair={subject.pair} bookedJob={bookedJob} canSearch={canSearch} disabled={disabled} onUseOther={onChangeLead} onNoLead={onNoLead} />
    );
  }
  if (subject.kind === "referral" || subject.kind === "existing") {
    return (
      <div className="bf-subject" data-testid="finish-booking-subject" data-kind={subject.kind}>
        <span className="bf-subject__name">{subject.kind === "referral" ? FLOW.referralTitle : FLOW.existingTitle}</span>
        <small>{subject.kind === "referral" ? COPY.referralNoLead : COPY.reviewExisting}</small>
      </div>
    );
  }
  const actions = (
    <div className="bf-subject__choices">
      {canSearch ? (
        <button type="button" className="crm-button crm-button--quiet crm-button--sm" disabled={disabled} onClick={onChangeLead} data-testid="finish-change-lead">
          {subject.kind === "lead" ? FLOW.changeLead : FLOW.findLead}
        </button>
      ) : null}
      {subject.kind !== "leadless" ? (
        <button type="button" className="crm-button crm-button--quiet crm-button--sm" disabled={disabled} onClick={onNoLead} data-testid="finish-no-lead">
          {COPY.noLead}
        </button>
      ) : null}
    </div>
  );
  if (subject.kind === "lead") {
    const lead = subject.lead;
    const chip = contactSyncChip(lead);
    const facts = [lead.lead_ref.model === "CallLead" ? FLOW.callLead : FLOW.formLead, formatPhone(lead.contact?.phone_number), lead.contact?.email?.trim(), lead.job_no ? `Job #${lead.job_no}` : ""].filter(Boolean);
    return (
      <div className="bf-subject" data-testid="finish-booking-lead" data-kind="lead">
        <div className="bf-subject__head">
          <span className="bf-subject__name">{candidateLeadName(lead)}</span>
          <Pill variant={lead.confidence === "high" ? "green" : "amber"}>
            {lead.confidence === "high" ? COPY.strongMatch : COPY.possibleMatch} · {matchedBy === "owner_chose" ? COPY.chosenByOwner : COPY.matchedByVantage}
          </Pill>
        </div>
        <div className="bf-subject__facts">
          {facts.map((fact) => (
            <span key={fact}>{fact}</span>
          ))}
        </div>
        {chip ? (
          <div>
            <EvidenceChip state={chip.state}>{chip.text}</EvidenceChip>
          </div>
        ) : null}
        {actions}
      </div>
    );
  }
  return (
    <div className="bf-subject bf-subject--empty" data-testid="finish-booking-no-lead" data-kind={subject.kind}>
      <span className="bf-subject__name">{subject.kind === "leadless" ? COPY.noLeadChosen : attachesSavedLead ? FLOW.savedLeadTitle : FLOW.noStrongMatchTitle}</span>
      <small>{subject.kind === "leadless" ? COPY.noLeadChosenHint : searching ? COPY.lookingForCustomer : attachesSavedLead ? FLOW.savedLeadHint : COPY.noStrongMatch}</small>
      {searchFailure ? <small role="alert">{searchFailure}</small> : null}
      {actions}
    </div>
  );
}

function FinishForm({ detail, onFiled }: { detail: GranotLifecycleCaseDetail; onFiled: (filed: FinishFiled) => void }) {
  const queryClient = useQueryClient();
  const mode = finishModeOf(detail.mode);
  const booking = detail.official_current.booking;
  const catalog = useCatalogOptions();
  const lastMerchant = useLastMerchant();
  const attempt = useAttempt();

  const health = useQuery({ queryKey: queryKeys.granotLifecycle.health(), queryFn: fetchGranotLifecycleHealth });
  const commandsEnabled = health.data?.flags.GRANOT_LIFECYCLE_BOOKING_COMMANDS_ENABLED === true && detail.capabilities.commands;
  const sent = useQuery({
    queryKey: queryKeys.granotLifecycle.creatingObservation(detail.case_id),
    queryFn: () => fetchBookingIntakeCreatingObservation(detail.case_id),
  });
  const statement = sent.data ? readGranotStatement(sent.data.observation) : undefined;

  // Who the booking is for: the matched lead stands in until the Owner changes it or picks "No lead".
  const matched = useMatchedLead(detail.case_id, { askable: mode === "create" && detail.candidate_search.available });
  const [noLead, setNoLead] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  // Form–Call sibling pair: the original Form is the default until the Owner picks another lead.
  const [pairDeclined, setPairDeclined] = useState(false);
  const pair = mode === "create" && !pairDeclined && !detail.form_call_pair?.move_to_original_form ? detail.form_call_pair : undefined;
  const subject = finishSubject(mode, matched.lead, noLead, pair);
  const granotName = detail.observed_context.contact?.name?.trim() || "";
  // Without a selected lead or a manual name, Confirm uses the saved suggestion.
  const attachesSavedLead = detail.candidate_search.attaches_saved_lead === true;
  const need = matchReasonNeed(subject, detail.normalized_job_no);

  const agents = catalog.agents.filter((item) => item.active);
  const merchants = catalog.merchants.filter((item) => item.active);
  const [draft, setDraft] = useState<FinishDraft>(() => initialFinishDraft(booking));
  const change = (patch: Partial<FinishDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const remembered = mode === "review" ? undefined : rememberedMerchantId(merchants, lastMerchant);
  const effective: FinishDraft = { ...draft, merchantId: draft.merchantId || remembered || "" };
  const names = {
    agent: agents.find((item) => item.id === effective.agentId)?.name,
    split: agents.find((item) => item.id === effective.splitId)?.name,
    merchant: merchants.find((item) => item.id === effective.merchantId)?.name,
  };

  const [step, setStep] = useState<"details" | "review" | "cancel">("details");
  const [errors, setErrors] = useState<string[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [noActionOpen, setNoActionOpen] = useState(false);

  const invalidate = async (bookingId?: string) => {
    await invalidateGranotLifecycleCommandViews(queryClient, {
      caseId: detail.case_id,
      jobNo: detail.normalized_job_no,
      ...(subject.kind === "lead" ? { lead: { model: subject.lead.lead_ref.model, id: subject.lead.lead_ref.id } } : {}),
      bookingId: bookingId ?? booking?.id,
    });
    await queryClient.invalidateQueries({ queryKey: queryKeys.dailyOperations.snapshot() });
  };

  const changes =
    mode === "review" && booking
      ? bookingChanges(booking, effective, {
          ...names,
          agentName: (id) => agents.find((item) => item.id === id)?.name,
          merchantName: (id) => merchants.find((item) => item.id === id)?.name,
        })
      : [];

  const toReview = () => {
    const problems = mode === "review" ? validateUpdate(booking, effective, changes) : validateFinish(subject, effective, detail.normalized_job_no).errors;
    setErrors(problems);
    if (!problems.length) {
      setFileError(null);
      setStep("review");
    }
  };

  const file = async () => {
    const checked = validateFinish(mode === "review" ? { kind: "existing" } : subject, effective, detail.normalized_job_no);
    if (!checked.details) {
      setErrors(checked.errors);
      setStep("details");
      return;
    }
    if (mode === "review" && !changes.length) {
      // Nothing changed since the review opened (the booking may have been reloaded): nothing to save.
      setErrors(validateUpdate(booking, effective, changes));
      setStep("details");
      return;
    }
    const details = checked.details;
    setSubmitting(true);
    setFileError(null);
    try {
      let bookingId: string | undefined;
      let message: string;
      let result: unknown;
      if (mode === "create") {
        const body = confirmBookingBody(detail, subject, effective, details, detail.normalized_job_no);
        const created = await confirmGranotBooking(detail.case_id, body, attempt.keyFor(JSON.stringify(body)));
        if (!created.booking_ref) throw new Error(FLOW.missingBookingRef);
        result = created;
        bookingId = created.booking_ref.id;
        message =
          created.outcome === "booking_created"
            ? (subject.kind === "pair_form"
              ? COPY.filedPairForm
              : created.owner_notice ?? (created.is_leadless_booking ? COPY.filedLeadless : COPY.filedWithLead))
            : COPY.alreadySatisfied;
      } else if (mode === "referral") {
        const body = confirmBookingBody(detail, subject, effective, details, detail.normalized_job_no);
        const created = await createGranotReferralBooking(detail.case_id, body, attempt.keyFor(JSON.stringify(body)));
        if (!created.booking_ref) throw new Error(FLOW.missingBookingRef);
        result = created;
        bookingId = created.booking_ref.id;
        message = created.outcome === "referral_booking_created" ? COPY.filedReferral : COPY.alreadySatisfied;
      } else {
        const body = { expected_case_revision: detail.case_revision, expected_booking_revision: booking!.domain_revision, official_booking_details: details };
        const updated = await updateGranotBooking(detail.case_id, body, attempt.keyFor(JSON.stringify(body)));
        result = updated;
        bookingId = updated.booking_ref?.id ?? booking!.id;
        message = updated.outcome === "booking_updated" ? COPY.filedUpdated : COPY.alreadySatisfied;
      }
      attempt.clear();
      rememberMerchant(effective.merchantId);
      onFiled({
        message,
        bookingId,
        sheetSync: saveSheetSyncOf(result),
        ...(subject.kind === "lead" ? { lead: { model: subject.lead.lead_ref.model, id: subject.lead.lead_ref.id } } : {}),
        ...(subject.kind === "pair_form" ? { lead: { model: "FormLead" as const, id: subject.pair.form.lead_id } } : {}),
      });
      await invalidate(bookingId);
    } catch (error) {
      if (error instanceof GranotLifecycleApiError && error.status === 409) {
        // The case moved on: reload it underneath; the draft stays for another look.
        setFileError(intakeOwnerCommandConflictCopy(error.code));
        await invalidate();
      } else {
        setFileError(error instanceof Error ? error.message : FLOW.fileFailed);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (step === "cancel" && booking) {
    return (
      <GranotCancellationSteps
        detail={detail}
        booking={booking}
        commandsEnabled={commandsEnabled}
        agentNames={agents.map((item) => item.name)}
        onBack={() => setStep("details")}
        onFiled={onFiled}
        invalidate={() => invalidate(booking.id)}
      />
    );
  }

  if (step === "review") {
    return (
      <div className="bf" data-testid="finish-booking-review" data-mode={mode}>
        <BookingFlowProgress step="review" />
        {mode === "review" ? (
          <section className="bf-changes" aria-label={FLOW.changesTitle(detail.job_no)} data-testid="finish-booking-changes">
            <h3>{FLOW.changesTitle(detail.job_no)}</h3>
            <BookingFlowReview rows={changes.map((row) => ({ label: row.field, value: `${row.from} → ${row.to}` }))} />
          </section>
        ) : null}
        <BookingFlowReview rows={finishReviewRows(subject, detail.job_no, effective, names, booking?.customer_name)} testId="finish-booking-review-rows" />
        <BookingFlowNote testId="finish-booking-review-copy">
          <p>{mode === "review" ? FLOW.reviewUpdateCopy : FLOW.reviewCopy}</p>
        </BookingFlowNote>
        {fileError ? <ReadFailure what={FLOW.fileFailed} error={fileError} inset /> : null}
        {!commandsEnabled && health.isSuccess ? <p className="bf-field__hint" role="status">{INTAKE_COMMANDS_OFF}</p> : null}
        <div className="bf-actions">
          <button type="button" className="crm-button crm-button--quiet" onClick={() => setStep("details")} disabled={submitting}>
            {FLOW.editDetails}
          </button>
          <div className="bf-actions__end">
            <button
              type="button"
              className="crm-button crm-button--primary"
              onClick={() => void file()}
              disabled={submitting || !commandsEnabled}
              data-testid="finish-booking-file"
            >
              {submitting ? (mode === "review" ? COPY.updating : COPY.filing) : mode === "review" ? COPY.updateBooking : COPY.fileBooking}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
    <form
      className="bf"
      data-testid="finish-booking-form"
      data-mode={mode}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        toReview();
      }}
    >
      <BookingFlowProgress step="details" />
      <GranotReferenceCard mode={mode} statement={statement} raw={sent.data?.granot_statement} booking={booking} />
      <FinishSubjectCard
        subject={subject}
        booking={booking}
        matchedBy={matched.origin}
        searching={matched.stillSearching}
        searchFailure={matched.searchFailure}
        canSearch={detail.candidate_search.available}
        bookedJob={detail.job_no}
        movePair={mode === "review" ? detail.form_call_pair?.move_to_original_form : undefined}
        attachesSavedLead={attachesSavedLead}
        onChangeLead={() => setPanelOpen(true)}
        onNoLead={() => {
          setNoLead(true);
          // The name is the booking's provenance with no lead: start from Granot's name when it sent one.
          change({ matchReason: "", customerName: draft.customerName ?? granotName });
        }}
      />
      {subject.kind === "referral" || subject.kind === "leadless" ? (
        <FlowField label={subject.kind === "leadless" ? COPY.customerName : COPY.customerNameOptional} id="tf-customer-name">
          <input
            id="tf-customer-name"
            aria-required={subject.kind === "leadless"}
            className="crm-input"
            autoComplete="off"
            maxLength={200}
            required={subject.kind === "leadless"}
            value={draft.customerName ?? ""}
            onChange={(event) => change({ customerName: event.target.value })}
            data-testid="finish-customer-name"
          />
          <span className="bf-field__hint">{subject.kind === "leadless" ? COPY.customerNameHint : COPY.referralNameHint}</span>
        </FlowField>
      ) : null}
      {need ? (
        <div className="bf-note bf-note--amber" data-testid="finish-match-reason">
          <p>
            <b>{need.jobDiffers ? FLOW.differentJob : FLOW.otherSource}</b>
          </p>
          <p>{need.jobDiffers && subject.kind === "lead" ? FLOW.differentJobHint(subject.lead.job_no ?? "", detail.job_no) : FLOW.otherSourceHint}</p>
          <label className="bf-field" style={{ marginTop: 8 }}>
            <span className="bf-field__label">{FLOW.explainMatch}</span>
            <textarea
              className="crm-input"
              rows={2}
              maxLength={OVERRIDE_REASON_MAX}
              value={draft.matchReason}
              onChange={(event) => change({ matchReason: event.target.value })}
            />
            <span className="bf-field__hint">{FLOW.reasonCount(draft.matchReason.trim().length)}</span>
          </label>
        </div>
      ) : null}

      <div className="bf-fields">
        <FlowField label={COPY.bookDate} id="tf-book-date">
          <input id="tf-book-date" type="date" className="crm-input" value={draft.bookDate} onChange={(event) => change({ bookDate: event.target.value })} />
        </FlowField>
        <div className="bf-field">
          <span className="bf-field__label">{COPY.merchant}</span>
          <CrmSelect
            label={COPY.merchant}
            value={effective.merchantId}
            options={[{ value: "", label: COPY.chooseMerchant }, ...merchants.map((item) => ({ value: item.id, label: item.name }))]}
            active={Boolean(effective.merchantId)}
            onChange={(merchantId) => change({ merchantId })}
          />
          {!draft.merchantId && remembered ? <span className="bf-field__hint">{COPY.lastUsed}</span> : null}
        </div>
        <FlowField label={COPY.binder} id="tf-binder" hint={mode === "review" && booking ? FLOW.savedValue(centsText(booking.total_binder_amount), statement?.money.estimate) : undefined}>
          <input id="tf-binder" inputMode="decimal" className="crm-input" value={draft.binder} onChange={(event) => change({ binder: event.target.value })} />
        </FlowField>
        <FlowField label={COPY.deposit} id="tf-deposit" hint={mode === "review" && booking ? FLOW.savedValue(centsText(booking.deposit_amount)) : undefined}>
          <input id="tf-deposit" inputMode="decimal" className="crm-input" value={draft.deposit} onChange={(event) => change({ deposit: event.target.value })} />
        </FlowField>
        <div className="bf-field">
          <span className="bf-field__label">{COPY.agent}</span>
          <CrmSelect
            label={COPY.agent}
            value={effective.agentId}
            options={[{ value: "", label: COPY.chooseAgent }, ...agents.map((item) => ({ value: item.id, label: item.name }))]}
            active={Boolean(effective.agentId)}
            onChange={(agentId) => change({ agentId })}
          />
        </div>
        <div className="bf-field">
          <span className="bf-field__label">{COPY.splitWith}</span>
          <CrmSelect
            label={COPY.splitWith}
            value={effective.splitId}
            options={[{ value: "", label: COPY.noSplit }, ...agents.filter((item) => item.id !== effective.agentId).map((item) => ({ value: item.id, label: item.name }))]}
            active={Boolean(effective.splitId)}
            onChange={(splitId) => change({ splitId })}
          />
        </div>
        <div className="bf-field bf-field--wide">
          <span className="bf-field__label">{FLOW.allocation}</span>
          <span className="bf-allocation" data-testid="finish-allocation">
            {finishAllocation(effective.binder, names.agent, names.split)}
          </span>
        </div>
        {catalog.isLoading ? <p className="bf-field__hint bf-field--wide" role="status">{COPY.catalogLoading}</p> : null}
      </div>

      {errors.length ? (
        <ul className="bf-error" role="alert" data-testid="finish-booking-errors">
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}
      {!commandsEnabled && health.isSuccess ? <p className="bf-field__hint" role="status">{INTAKE_COMMANDS_OFF}</p> : null}
      {mode === "review" && booking && detail.capabilities.confirm_cancellation ? (
        <button type="button" className="crm-button crm-button--quiet crm-button--sm tf-cancel" onClick={() => setStep("cancel")} data-testid="finish-record-cancellation">
          {FLOW.recordCancellation}
        </button>
      ) : mode === "review" && intakeWorkbenchShowsPublicCancel(detail) && booking?.id ? (
        <Link className="crm-link" href={intakePublicCancelHref(booking.id)}>
          {FLOW.recordCancellation} →
        </Link>
      ) : null}
      <div className="bf-actions">
        {mode === "review" ? (
          <button type="button" className="crm-button crm-button--quiet" aria-expanded={noActionOpen} onClick={() => setNoActionOpen((value) => !value)}>
            {COPY.noAction} ▾
          </button>
        ) : (
          <span />
        )}
        <div className="bf-actions__end">
          <button type="submit" className="crm-button crm-button--primary" data-testid="finish-to-review">
            {mode === "review" ? FLOW.toReviewUpdate : FLOW.toReview}
          </button>
        </div>
      </div>
    </form>
    {mode === "review" && noActionOpen ? (
      <NoActionPanel
        caseId={detail.case_id}
        caseRevision={detail.case_revision}
        commandsEnabled={commandsEnabled}
        onFiled={(message) => onFiled({ message })}
        invalidate={invalidate}
      />
    ) : null}

    {panelOpen ? (
      <CaseChangeLeadPanel
        caseId={detail.case_id}
        jobNo={detail.job_no}
        current={subject.kind === "lead" ? subject.lead : undefined}
        onCancel={() => setPanelOpen(false)}
        onChoose={({ candidate, overrideReason }) => {
          matched.chooseLead(candidate);
          setNoLead(false);
          setPairDeclined(true);
          setDraft((current) => draftAfterLeadChoice(current, overrideReason));
          setPanelOpen(false);
        }}
      />
    ) : null}
    </>
  );
}

function FlowField({ label, id, hint, children }: { label: string; id: string; hint?: string; children: ReactNode }) {
  return (
    <div className="bf-field">
      <label htmlFor={id} className="bf-field__label">
        {label}
      </label>
      {children}
      {hint ? <span className="bf-field__ref">{hint}</span> : null}
    </div>
  );
}
