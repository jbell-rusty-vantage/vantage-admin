"use client";
/**
 * Book lead (Booking workflows mockup, "Lead → Booking"): 1 · Details → 2 · Review → 3 · Receipt, in Harbor Blue.
 *
 * - The linked lead sits on top with Change Lead: a side panel on desktop, full screen on phones. Cancel returns to
 *   the unchanged draft. Leadless and Referral are explicit choices; nothing makes up a lead.
 * - Official date, job number, binder, deposit, merchant and agents are typed by staff. The Granot estimate shows
 *   beside the binder for comparison only and never fills a field.
 * - Review shows every value and the split in cents (spare cent to the primary agent). Filing from a lead sends a
 *   `submission_id` that is reused when the same body is retried, plus `require_unbooked_lead`, so the server
 *   refuses a booked, cancelled or duplicate lead or a taken job number instead of overwriting a booking.
 * - The Receipt mounts `SheetWriteReceipt` for the new BookedLead.
 * Entry: `/bookings/new?lead_type=FormLead|CallLead&lead_id=<id>` from a lead's Book action, or bare. From a conflict
 * (`?conflict=<id>`) the draft starts with the Owner's sheet; the lead and the merchant are still chosen here.
 */
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Info, X } from "lucide-react";
import { isDuplicate, leadName, leadStatus, routeText, sourceCompanyText } from "@/components/leads/lead-card-model";
import { invalidateOperationalMutations } from "@/components/operational/operational-helpers";
import { leadHref as leadRecordHref, recordHref } from "@/components/operational/record-href";
import { BookingFlowNote, BookingFlowProgress, BookingFlowReview } from "@/components/records/booking-flow";
import { SheetWriteReceipt } from "@/components/records/sheet-write-receipt";
import { formatPhone, formatRelative } from "@/components/ui/crm/format";
import { CrmCard, CrmSelect, Notice, PageHeader, ReadFailure, SearchBox, SkeletonLine } from "@/components/ui/crm/primitives";
import { BookingRefusedError, fetchAdminDetail, fetchAdminList, fileBooking, getRecordId, type AdminRecord, type BookingFiled } from "@/lib/api/admin";
import { leadListFilters, type LeadFilterState, type LeadKind } from "@/lib/api/leads";
import { fetchLeadSourceCompanies, toLeadSourceCompanyOptions } from "@/lib/api/sourceCompanies";
import { useCatalogOptions } from "@/lib/api/use-catalog-options";
import { isReferralSourceCompany, LOCAL_TYPE_OPTIONS, SOURCE_COMPANY_OPTIONS } from "@/lib/constants/domain";
import { floridaCalendarDateInputValue } from "@/lib/floridaTime";
import { queryKeys } from "@/lib/query/keys";
import { ConflictUnavailable } from "./conflicts/conflict-fix-card";
import { FIX_COPY } from "./conflicts/conflicts-copy";
import { bookDraftFromConflict } from "./conflicts/conflicts-model";
import { useOpenConflict } from "./conflicts/use-booking-conflicts";
import { BOOK_LEAD_COPY as COPY } from "./book-lead-copy";
import {
  allocationPreview,
  bookReviewRows,
  buildBookRequest,
  createAttemptKeys,
  draftAfterLeadChange,
  emptyBookDraft,
  granotReference,
  jobDiffersFromLead,
  jobLocked,
  leadJobNo,
  leadUnavailable,
  withSubmissionId,
  JOB_REASON_MAX,
  type BookDraft,
  type BookRequest,
  type BookSubject,
  type LeadType,
} from "./book-lead-model";

type Option = { value: string; label: string };
const leadResource = (type: LeadType) => (type === "FormLead" ? "form-leads" : "call-leads");
const leadHref = (type: LeadType, id: string) => leadRecordHref(type === "FormLead" ? "form" : "call", id);
const bookingHref = (id: string) => recordHref("booked_lead", id) ?? "/bookings";

// ---------------------------------------------------------------------------------------------------------------
// The linked lead

export function BookLeadSubjectCard({
  subject,
  onChangeLead,
  onChooseKind,
}: {
  subject: BookSubject;
  onChangeLead: () => void;
  onChooseKind: (kind: "leadless" | "referral") => void;
}) {
  if (subject?.kind === "lead") {
    const lead = subject.lead;
    const unavailable = leadUnavailable(lead);
    const facts = [formatPhone(lead.phone_number), leadJobNo(lead) ? `Job #${leadJobNo(lead)}` : "", routeText(lead), sourceCompanyText(lead)].filter(Boolean);
    return (
      <div className="bf-subject" data-testid="book-lead-subject" data-kind="lead">
        <div className="bf-subject__head">
          <span className="bf-subject__name">{leadName(lead)}</span>
          <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={onChangeLead}>
            {COPY.changeLead}
          </button>
        </div>
        <div className="bf-subject__facts">
          <span>{subject.leadType === "FormLead" ? COPY.formLead : COPY.callLead}</span>
          {facts.map((fact) => (
            <span key={fact}>{fact}</span>
          ))}
        </div>
        {unavailable ? <small className="bf-subject__warn">{COPY.leadBlocked(unavailable)}</small> : null}
      </div>
    );
  }
  if (subject) {
    return (
      <div className="bf-subject" data-testid="book-lead-subject" data-kind={subject.kind}>
        <div className="bf-subject__head">
          <span className="bf-subject__name">{subject.kind === "leadless" ? COPY.leadlessTitle : COPY.referralTitle}</span>
          <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={onChangeLead}>
            {COPY.useLead}
          </button>
        </div>
        <small>{subject.kind === "leadless" ? COPY.leadlessHint : COPY.referralHint}</small>
      </div>
    );
  }
  return (
    <div className="bf-subject bf-subject--empty" data-testid="book-lead-subject" data-kind="none">
      <span className="bf-subject__name">{COPY.noLeadTitle}</span>
      <small>{COPY.noLeadHint}</small>
      <div className="bf-subject__choices">
        <button type="button" className="crm-button crm-button--primary crm-button--sm" onClick={onChangeLead}>
          {COPY.findLead}
        </button>
        <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={() => onChooseKind("leadless")}>
          {COPY.leadless}
        </button>
        <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={() => onChooseKind("referral")}>
          {COPY.referral}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Change Lead: a side panel on desktop, full screen on phones

const PICKER_STATE: LeadFilterState = {
  q: null,
  kind: null,
  show: "regular",
  status: "open",
  company: null,
  feed: null,
  agent: null,
  from: null,
  to: null,
  dateField: "timestamp",
  sort: "received_desc",
  noSync: "any",
  moveSize: null,
  local: null,
};
const PICKER_LIMIT = 10;

/** The open, non-duplicate leads of both kinds for a search (name, phone or job number), newest first. */
export function changeLeadFilters(q: string | null, kind: LeadKind) {
  return { ...leadListFilters({ ...PICKER_STATE, q }, kind), limit: PICKER_LIMIT };
}

export function ChangeLeadPanel({
  current,
  initialQuery,
  onChoose,
  onCancel,
}: {
  current: { leadType: LeadType; lead: AdminRecord } | null;
  initialQuery?: string | null;
  onChoose: (leadType: LeadType, lead: AdminRecord) => void;
  onCancel: () => void;
}) {
  const [q, setQ] = useState<string | null>(initialQuery ?? null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const forms = useQuery({
    queryKey: queryKeys.lists.resource("book-lead-picker-form", changeLeadFilters(q, "form")),
    queryFn: () => fetchAdminList<AdminRecord>("form-leads", changeLeadFilters(q, "form")),
  });
  const calls = useQuery({
    queryKey: queryKeys.lists.resource("book-lead-picker-call", changeLeadFilters(q, "call")),
    queryFn: () => fetchAdminList<AdminRecord>("call-leads", changeLeadFilters(q, "call")),
  });
  const currentId = current ? getRecordId(current.lead) : null;
  const rows: Array<{ leadType: LeadType; lead: AdminRecord }> = [
    ...(forms.data?.items ?? []).map((lead) => ({ leadType: "FormLead" as const, lead })),
    ...(calls.data?.items ?? []).map((lead) => ({ leadType: "CallLead" as const, lead })),
  ]
    .filter((row) => !leadUnavailable(row.lead) && !isDuplicate(row.lead))
    .sort((a, b) => String(b.lead.timestamp ?? "").localeCompare(String(a.lead.timestamp ?? "")));
  const loading = forms.isLoading || calls.isLoading;
  const failed = forms.isError && calls.isError;

  return (
    <div className="bf-panel" role="dialog" aria-modal="true" aria-labelledby="change-lead-title" data-testid="change-lead-panel">
      <button type="button" className="bf-panel__scrim" aria-label={COPY.panelCancel} onClick={onCancel} tabIndex={-1} />
      <section className="bf-panel__sheet">
        <header className="bf-panel__head">
          <div>
            <h2 id="change-lead-title">{COPY.panelTitle}</h2>
            <p>{COPY.panelHint}</p>
          </div>
          <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={onCancel} aria-label={COPY.panelCancel}>
            <X aria-hidden="true" width={16} height={16} />
          </button>
        </header>
        <div className="bf-panel__current">
          <span className="bf-field__label">{COPY.panelCurrent}</span>
          {current ? <LeadOption leadType={current.leadType} lead={current.lead} chosen /> : <small>{COPY.panelNone}</small>}
        </div>
        <SearchBox value={q} onSearch={setQ} placeholder={COPY.panelSearch} />
        {failed ? <ReadFailure what={COPY.panelFailed} error={forms.error ?? calls.error} onRetry={() => void Promise.all([forms.refetch(), calls.refetch()])} inset /> : null}
        {loading ? (
          <div style={{ display: "grid", gap: 8 }} aria-busy="true">
            <SkeletonLine width="70%" height={16} />
            <SkeletonLine width="55%" height={16} />
          </div>
        ) : null}
        {!loading && !failed && rows.length === 0 ? <p className="bf-field__hint">{COPY.panelEmpty}</p> : null}
        <ul className="bf-panel__list">
          {rows.map((row) => {
            const id = getRecordId(row.lead);
            return (
              <li key={`${row.leadType}:${id}`}>
                <LeadOption leadType={row.leadType} lead={row.lead} chosen={id === currentId} onChoose={() => onChoose(row.leadType, row.lead)} />
              </li>
            );
          })}
        </ul>
        <div className="bf-actions">
          <button type="button" className="crm-button crm-button--quiet" onClick={onCancel}>
            {COPY.panelCancel}
          </button>
        </div>
      </section>
    </div>
  );
}

function LeadOption({ leadType, lead, chosen = false, onChoose }: { leadType: LeadType; lead: AdminRecord; chosen?: boolean; onChoose?: () => void }) {
  const job = leadJobNo(lead);
  const status = leadStatus(lead);
  return (
    <div className="bf-option" data-chosen={chosen ? "true" : "false"}>
      <div className="bf-option__main">
        <strong>{leadName(lead)}</strong>
        <span className="bf-option__facts">
          {[leadType === "FormLead" ? COPY.formLead : COPY.callLead, formatPhone(lead.phone_number), job ? `Job #${job}` : "", routeText(lead), sourceCompanyText(lead), lead.timestamp ? `${COPY.received} ${formatRelative(lead.timestamp)}` : ""]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {status.key !== "open" ? <small>{status.label}</small> : null}
      </div>
      {chosen ? (
        <span className="bf-option__chosen">{COPY.panelChosen}</span>
      ) : onChoose ? (
        <button type="button" className="crm-button crm-button--primary crm-button--sm" onClick={onChoose}>
          {COPY.panelChoose}
        </button>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Steps

export function BookLeadDetailsStep({
  subject,
  draft,
  onChange,
  agentOptions,
  merchantOptions,
  sourceOptions,
  errors,
  onReview,
  backHref,
}: {
  subject: BookSubject;
  draft: BookDraft;
  onChange: (patch: Partial<BookDraft>) => void;
  agentOptions: Option[];
  merchantOptions: Option[];
  sourceOptions: Option[];
  errors: string[];
  onReview: () => void;
  backHref: string | null;
}) {
  const locked = jobLocked(subject);
  const differs = jobDiffersFromLead(subject, draft);
  const contactFields = subject?.kind === "leadless" || subject?.kind === "referral";
  return (
    <form
      className="bf"
      data-testid="book-lead-details"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onReview();
      }}
    >
      <div className="bf-fields">
        <label className="bf-field">
          <span className="bf-field__label">{COPY.bookDate}</span>
          <input type="date" className="crm-input" value={draft.bookDate} onChange={(event) => onChange({ bookDate: event.target.value })} required />
        </label>
        <div className="bf-field">
          <label htmlFor="book-lead-job" className="bf-field__label">{COPY.jobNo}</label>
          <input
            id="book-lead-job"
            className="crm-input"
            value={draft.jobNo}
            readOnly={locked}
            aria-describedby={locked ? "book-lead-job-locked" : undefined}
            onChange={(event) => onChange({ jobNo: event.target.value, jobTouched: true })}
            required
          />
          {locked ? <span id="book-lead-job-locked" className="bf-field__hint">{COPY.jobLocked}</span> : null}
        </div>
        {differs && subject?.kind === "lead" ? (
          <div className="bf-field bf-field--wide">
            <div className="bf-note bf-note--amber" data-testid="book-lead-job-differs">
              <p>{COPY.jobDiffers(leadJobNo(subject.lead))}</p>
              <label className="bf-field" style={{ marginTop: 8 }}>
                <span className="bf-field__label">{COPY.jobReason}</span>
                <textarea
                  className="crm-input"
                  rows={2}
                  maxLength={JOB_REASON_MAX}
                  value={draft.jobReason}
                  onChange={(event) => onChange({ jobReason: event.target.value })}
                  aria-describedby="book-lead-job-reason-count"
                />
                <span id="book-lead-job-reason-count" className="bf-field__hint">{COPY.jobReasonHint(draft.jobReason.trim().length)}</span>
              </label>
            </div>
          </div>
        ) : null}
        {contactFields ? (
          <>
            <label className="bf-field">
              <span className="bf-field__label">{COPY.customerName}</span>
              <input className="crm-input" value={draft.customerName} onChange={(event) => onChange({ customerName: event.target.value })} />
            </label>
            <label className="bf-field">
              <span className="bf-field__label">{COPY.customerPhone}</span>
              <input className="crm-input" inputMode="tel" value={draft.customerPhone} onChange={(event) => onChange({ customerPhone: event.target.value })} />
            </label>
          </>
        ) : null}
        <div className="bf-field">
          <label htmlFor="book-lead-binder" className="bf-field__label">{COPY.binder}</label>
          <input
            id="book-lead-binder"
            className="crm-input"
            inputMode="decimal"
            value={draft.binder}
            onChange={(event) => onChange({ binder: event.target.value })}
            aria-describedby="book-lead-granot"
            required
          />
          <span id="book-lead-granot" className="bf-field__ref" data-testid="book-lead-granot-reference">
            {subject?.kind === "lead" ? granotReference(subject) : COPY.officialHint}
          </span>
        </div>
        <label className="bf-field">
          <span className="bf-field__label">{COPY.deposit}</span>
          <input className="crm-input" inputMode="decimal" value={draft.deposit} onChange={(event) => onChange({ deposit: event.target.value })} required />
        </label>
        <div className="bf-field">
          <span className="bf-field__label">{COPY.merchant}</span>
          <CrmSelect label={COPY.merchant} value={draft.merchant} options={[{ value: "", label: COPY.merchantBlank }, ...merchantOptions]} active={Boolean(draft.merchant)} onChange={(merchant) => onChange({ merchant })} />
        </div>
        <div className="bf-field">
          <span className="bf-field__label">{COPY.agent}</span>
          <CrmSelect label={COPY.agent} value={draft.agent} options={[{ value: "", label: COPY.agentBlank }, ...agentOptions]} active={Boolean(draft.agent)} onChange={(agent) => onChange({ agent })} />
        </div>
        <div className="bf-field">
          <span className="bf-field__label">{COPY.splitAgent}</span>
          <CrmSelect
            label={COPY.splitAgent}
            value={draft.splitAgent}
            options={[{ value: "", label: COPY.splitBlank }, ...agentOptions.filter((option) => option.value !== draft.agent)]}
            active={Boolean(draft.splitAgent)}
            onChange={(splitAgent) => onChange({ splitAgent })}
          />
        </div>
        {subject?.kind === "leadless" ? (
          <div className="bf-field">
            <span className="bf-field__label">{COPY.sourceCompany}</span>
            <CrmSelect label={COPY.sourceCompany} value={draft.sourceCompany} options={[{ value: "", label: COPY.sourceBlank }, ...sourceOptions]} active={Boolean(draft.sourceCompany)} onChange={(sourceCompany) => onChange({ sourceCompany })} />
          </div>
        ) : null}
        {contactFields ? (
          <div className="bf-field">
            <span className="bf-field__label">{COPY.local}</span>
            <CrmSelect label={COPY.local} value={draft.local} options={[{ value: "", label: COPY.localBlank }, ...LOCAL_TYPE_OPTIONS]} active={Boolean(draft.local)} onChange={(local) => onChange({ local })} />
          </div>
        ) : null}
        <div className="bf-field bf-field--wide">
          <span className="bf-field__label">{COPY.allocation}</span>
          <span className="bf-allocation" data-testid="book-lead-allocation">{allocationPreview(draft.binder, draft.agent, draft.splitAgent)}</span>
        </div>
      </div>
      {errors.length ? (
        <ul className="bf-error" role="alert" data-testid="book-lead-errors">
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}
      <div className="bf-actions">
        {backHref ? (
          <Link href={backHref} className="crm-button crm-button--quiet">
            {COPY.backToLead}
          </Link>
        ) : (
          <span />
        )}
        <div className="bf-actions__end">
          <button type="submit" className="crm-button crm-button--primary">
            {COPY.toReview}
          </button>
        </div>
      </div>
    </form>
  );
}

export function BookLeadReviewStep({
  rows,
  error,
  pending,
  onEdit,
  onFile,
}: {
  rows: Array<{ label: string; value: string }>;
  error: Error | null;
  pending: boolean;
  onEdit: () => void;
  onFile: () => void;
}) {
  const refused = error instanceof BookingRefusedError ? error : null;
  return (
    <div className="bf" data-testid="book-lead-review">
      <BookingFlowReview rows={rows} testId="book-lead-review-rows" />
      <BookingFlowNote testId="book-lead-review-copy">
        <p>{COPY.reviewCopy}</p>
      </BookingFlowNote>
      {error ? (
        <div className="bf">
          <ReadFailure what={COPY.failed} error={error} inset />
          {refused?.existingBookingId ? (
            <Link href={bookingHref(refused.existingBookingId)} className="crm-button crm-button--quiet crm-button--sm" style={{ justifySelf: "start" }}>
              {COPY.refusedOpen}
            </Link>
          ) : null}
          {!refused ? <p className="bf-field__hint" style={{ margin: 0 }}>{COPY.retryHint}</p> : null}
        </div>
      ) : null}
      <div className="bf-actions">
        <button type="button" className="crm-button crm-button--quiet" onClick={onEdit} disabled={pending}>
          {COPY.editDetails}
        </button>
        <div className="bf-actions__end">
          <button type="button" className="crm-button crm-button--primary" onClick={onFile} disabled={pending} data-testid="book-lead-file">
            {pending ? COPY.filing : COPY.file}
          </button>
        </div>
      </div>
    </div>
  );
}

export function BookLeadReceiptStep({ filed, leadHref: backLead, onAnother }: { filed: BookingFiled; leadHref: string | null; onAnother: () => void }) {
  const title = filed.replayed ? COPY.replayedTitle : filed.reconciliationCaseId ? COPY.pendingTitle : COPY.doneTitle;
  return (
    <div className="bf" data-testid="book-lead-receipt" data-replayed={filed.replayed ? "true" : "false"}>
      <BookingFlowProgress step="receipt" />
      <Notice icon={filed.replayed ? Info : Check} title={title} tone={filed.replayed || filed.reconciliationCaseId ? "amber" : "green"} testId="book-lead-filed">
        {filed.replayed ? <p style={{ margin: 0 }}>{COPY.replayedBody}</p> : filed.reconciliationCaseId ? <p style={{ margin: 0 }}>{COPY.pendingBody}</p> : null}
      </Notice>
      {filed.bookingId ? <SheetWriteReceipt entityModel="BookedLead" entityId={filed.bookingId} save={filed.sheetSync} /> : null}
      <div className="crm-toolbar">
        {filed.bookingId ? (
          <Link href={bookingHref(filed.bookingId)} className="crm-button crm-button--quiet crm-button--sm">
            {COPY.openBooking}
          </Link>
        ) : null}
        {filed.reconciliationCaseId && <span>Pending case {filed.reconciliationCaseId}</span>}
        {backLead ? (
          <Link href={backLead} className="crm-button crm-button--quiet crm-button--sm">
            {COPY.openLead}
          </Link>
        ) : null}
        <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={onAnother}>
          {COPY.another}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The flow

function useUrlLead() {
  const searchParams = useSearchParams();
  const leadType: LeadType = searchParams.get("lead_type") === "CallLead" ? "CallLead" : "FormLead";
  const leadId = searchParams.get("lead_id")?.trim() || null;
  const hint = searchParams.get("call_job_no")?.trim() || searchParams.get("call_phone_number")?.trim() || null;
  return { leadType, leadId, hint };
}

export function BookLeadFlow({ seed = null }: { seed?: { draft: BookDraft; notes: string[] } | null }) {
  const url = useUrlLead();
  const queryClient = useQueryClient();
  const catalog = useCatalogOptions();
  const sourceCompanies = useQuery({
    queryKey: queryKeys.sourceCompanies.list(false),
    queryFn: () => fetchLeadSourceCompanies(),
    staleTime: 5 * 60 * 1000,
  });
  const urlLead = useQuery({
    queryKey: queryKeys.details.resource(leadResource(url.leadType), url.leadId ?? ""),
    queryFn: () => fetchAdminDetail<AdminRecord>(leadResource(url.leadType), url.leadId ?? ""),
    enabled: Boolean(url.leadId),
  });

  // undefined: follow the URL's lead. Anything else: chosen on this screen.
  const [chosen, setChosen] = useState<BookSubject | undefined>(undefined);
  const subject: BookSubject = chosen !== undefined ? chosen : urlLead.data ? { kind: "lead", leadType: url.leadType, lead: urlLead.data } : null;
  const [draft, setDraft] = useState<BookDraft>(() => seed?.draft ?? emptyBookDraft(floridaCalendarDateInputValue()));
  const [seededFromUrl, setSeededFromUrl] = useState(false);
  if (!seededFromUrl && urlLead.data && chosen === undefined) {
    setSeededFromUrl(true);
    setDraft((current) => draftAfterLeadChange(current, urlLead.data));
  }
  const [panelOpen, setPanelOpen] = useState(false);
  const [step, setStep] = useState<"details" | "review">("details");
  const [errors, setErrors] = useState<string[]>([]);
  const [request, setRequest] = useState<BookRequest | null>(null);
  const [filed, setFiled] = useState<BookingFiled | null>(null);
  const [attempt] = useState(() => createAttemptKeys());

  const sourceOptions = useMemo(() => {
    const fromServer = toLeadSourceCompanyOptions(sourceCompanies.data);
    return (fromServer.length ? fromServer : [...SOURCE_COMPANY_OPTIONS]).filter((option) => !isReferralSourceCompany(option.value));
  }, [sourceCompanies.data]);

  const mutation = useMutation({
    mutationFn: (next: BookRequest) => fileBooking(next.mode, withSubmissionId(next, attempt.keyFor)),
    onSuccess: async (result) => {
      attempt.clear();
      await invalidateOperationalMutations(queryClient);
      setFiled(result);
    },
  });

  const currentLead = subject?.kind === "lead" ? { leadType: subject.leadType, lead: subject.lead } : null;
  const backHref = currentLead ? leadHref(currentLead.leadType, getRecordId(currentLead.lead)) : null;

  if (filed) {
    return (
      <CrmCard testId="book-lead-receipt-card">
        <div className="crm-card__body" style={{ paddingTop: 16 }}>
          <BookLeadReceiptStep
            filed={filed}
            leadHref={backHref}
            onAnother={() => {
              setFiled(null);
              setChosen(null);
              setRequest(null);
              setStep("details");
              setDraft(emptyBookDraft(floridaCalendarDateInputValue()));
              mutation.reset();
            }}
          />
        </div>
      </CrmCard>
    );
  }

  if (url.leadId && urlLead.isLoading && chosen === undefined) {
    return (
      <CrmCard>
        <div className="crm-card__body" style={{ display: "grid", gap: 10, paddingTop: 16 }} aria-busy="true">
          <SkeletonLine width="50%" height={16} />
          <SkeletonLine width="80%" />
        </div>
      </CrmCard>
    );
  }

  const sourceLabel = sourceOptions.find((option) => option.value === draft.sourceCompany)?.label;

  return (
    <CrmCard title={step === "review" ? COPY.reviewTitle : COPY.title} testId="book-lead-flow">
      <div className="bf crm-card__body">
        <BookingFlowProgress step={step} />
        {url.leadId && urlLead.isError && chosen === undefined ? <ReadFailure what={COPY.leadFailed} error={urlLead.error} onRetry={() => void urlLead.refetch()} inset /> : null}
        {seed && step === "details" ? (
          <BookingFlowNote testId="book-lead-from-conflict">
            {[FIX_COPY.fromSheet, ...seed.notes].map((line) => <p key={line}>{line}</p>)}
          </BookingFlowNote>
        ) : null}
        <BookLeadSubjectCard
          subject={subject}
          onChangeLead={() => setPanelOpen(true)}
          onChooseKind={(kind) => {
            setChosen({ kind });
            setErrors([]);
          }}
        />
        {step === "review" && request && subject ? (
          <BookLeadReviewStep
            rows={bookReviewRows(subject, draft, sourceLabel)}
            error={mutation.error instanceof Error ? mutation.error : null}
            pending={mutation.isPending}
            onEdit={() => {
              mutation.reset();
              setStep("details");
            }}
            onFile={() => mutation.mutate(request)}
          />
        ) : (
          <BookLeadDetailsStep
            subject={subject}
            draft={draft}
            onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
            agentOptions={catalog.agentOptions}
            merchantOptions={catalog.merchantOptions}
            sourceOptions={sourceOptions}
            errors={errors}
            backHref={backHref}
            onReview={() => {
              const built = buildBookRequest(subject, draft);
              if (!built.ok) {
                setErrors(built.errors);
                return;
              }
              setErrors([]);
              setRequest(built.request);
              setStep("review");
            }}
          />
        )}
      </div>
      {panelOpen ? (
        <ChangeLeadPanel
          current={currentLead}
          initialQuery={currentLead ? null : url.hint ?? seed?.draft.jobNo}
          onCancel={() => setPanelOpen(false)}
          onChoose={(leadType, lead) => {
            setChosen({ kind: "lead", leadType, lead });
            setDraft((current) => draftAfterLeadChange(current, lead));
            setErrors([]);
            setStep("details");
            setPanelOpen(false);
          }}
        />
      ) : null}
    </CrmCard>
  );
}

/** The page body: header plus the flow. */
export function BookLeadPage() {
  const conflictId = useSearchParams().get("conflict");
  const { conflict, loading, error } = useOpenConflict(conflictId);
  const catalog = useCatalogOptions();
  const waiting = Boolean(conflictId) && (loading || catalog.isLoading);
  const [seed, setSeed] = useState<{ draft: BookDraft; notes: string[] } | null>(null);
  if (!waiting && !seed && conflict?.suggested_fix?.action === "file_booking") {
    setSeed(bookDraftFromConflict(conflict, emptyBookDraft(floridaCalendarDateInputValue()), catalog.agentOptions.map((option) => option.value)));
  }
  return (
    <div className="crm-page" style={{ padding: 0, maxWidth: 896 }}>
      <PageHeader title={COPY.title} subtitle={COPY.subtitle} />
      {conflictId && !waiting && !seed ? <ConflictUnavailable error={error} /> : null}
      {waiting ? <CrmCard><SkeletonLine width="50%" height={16} /></CrmCard> : <BookLeadFlow key={seed ? "conflict" : "blank"} seed={seed} />}
    </div>
  );
}

