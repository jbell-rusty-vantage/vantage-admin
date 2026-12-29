"use client";
/**
 * Precise Booking Form: the sale as the Owner writes it down, saved whether or not a lead matches. The server links a
 * lead it is sure of and otherwise says why (`lead_type: "Auto"`). Referral, chosen as the source, never has a lead.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useId, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChangeLeadPanel } from "@/components/bookings/book-lead-flow";
import { createAttemptKeys, withSubmissionId, type BookRequest } from "@/components/bookings/book-lead-model";
import { leadName } from "@/components/leads/lead-card-model";
import { invalidateOperationalMutations } from "@/components/operational/operational-helpers";
import { recordHref } from "@/components/operational/record-href";
import { CrmCard } from "@/components/ui/crm/primitives";
import { BookingRefusedError, fileBooking, getRecordId } from "@/lib/api/admin";
import { fetchLeadSourceCompanies } from "@/lib/api/sourceCompanies";
import type { SelectOption } from "@/lib/api/types";
import { useCatalogOptions } from "@/lib/api/use-catalog-options";
import { isReferralSourceCompany } from "@/lib/constants/domain";
import { floridaCalendarDateInputValue } from "@/lib/floridaTime";
import { queryKeys } from "@/lib/query/keys";
import { BOOKING_FORM_COPY as COPY } from "./booking-form-copy";
import { binderExceedsDeposit, bookingSourceOptions, buildPreciseBooking, emptyPreciseBookingDraft, type PreciseBookingDraft } from "./booking-form-fields";
import { BookingResult } from "./booking-form-result";

export function BookingForm() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const catalog = useCatalogOptions();
  const sourceCompanies = useQuery({
    queryKey: queryKeys.sourceCompanies.list(false),
    queryFn: () => fetchLeadSourceCompanies(),
    staleTime: 5 * 60 * 1000,
  });
  const sourceOptions = useMemo(() => bookingSourceOptions(sourceCompanies.data), [sourceCompanies.data]);

  const [attempt] = useState(() => createAttemptKeys());
  const [draft, setDraft] = useState(() => emptyPreciseBookingDraft(floridaCalendarDateInputValue(), searchParams));
  const [errors, setErrors] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(null);
  const change = (patch: Partial<PreciseBookingDraft>) => setDraft((current) => ({ ...current, ...patch }));

  const mutation = useMutation({
    mutationFn: (request: BookRequest) => fileBooking(request.mode, withSubmissionId(request, attempt.keyFor)),
    onSuccess: async () => {
      attempt.clear();
      await invalidateOperationalMutations(queryClient);
    },
  });

  if (mutation.data) {
    return (
      <BookingResult
        filed={mutation.data}
        jobNo={draft.jobNo.trim()}
        referral={mutation.variables.mode === "referral"}
        onAnother={() => {
          mutation.reset();
          setPicked(null);
          setDraft(emptyPreciseBookingDraft(floridaCalendarDateInputValue()));
        }}
      />
    );
  }

  const referral = isReferralSourceCompany(draft.source);
  return (
    <CrmCard testId="precise-booking-form">
      <form
        className="bf crm-card__body"
        style={{ paddingTop: 16 }}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (mutation.isPending) return;
          const built = buildPreciseBooking(draft);
          setErrors(built.ok ? [] : built.errors);
          if (built.ok) mutation.mutate(built.request);
          else mutation.reset();
        }}
      >
        <div className="bf-fields">
          <TextField label={COPY.customerName} value={draft.customerName} onChange={(customerName) => change({ customerName })} required />
          <TextField label={COPY.jobNo} value={draft.jobNo} onChange={(jobNo) => change({ jobNo })} required />
          <SelectField label={COPY.agent} blank={COPY.agentBlank} value={draft.agent} options={catalog.agentOptions} onChange={(agent) => change({ agent })} required />
          <SelectField
            label={COPY.splitAgent}
            blank={COPY.splitBlank}
            value={draft.splitAgent}
            options={catalog.agentOptions.filter((option) => option.value !== draft.agent || option.value === draft.splitAgent)}
            onChange={(splitAgent) => change({ splitAgent })}
          />
          <TextField label={COPY.binder} value={draft.binder} onChange={(binder) => change({ binder })} inputMode="decimal" required />
          <TextField label={COPY.deposit} value={draft.deposit} onChange={(deposit) => change({ deposit })} inputMode="decimal" required />
          {binderExceedsDeposit(draft) ? <p className="bf-field__hint bf-field--wide" role="status" style={{ margin: 0 }}>{COPY.binderLarger}</p> : null}
          <SelectField label={COPY.merchant} blank={COPY.merchantBlank} value={draft.merchant} options={catalog.merchantOptions} onChange={(merchant) => change({ merchant })} required />
          <TextField label={COPY.bookDate} type="date" value={draft.bookDate} onChange={(bookDate) => change({ bookDate })} required />
          <SelectField
            label={COPY.source}
            blank={COPY.sourceBlank}
            value={draft.source}
            options={sourceOptions}
            onChange={(source) => change({ source })}
            hint={referral ? COPY.referralHint : undefined}
          />
          <TextField label={COPY.customerPhone} type="tel" value={draft.customerPhone} onChange={(customerPhone) => change({ customerPhone })} />
          {referral ? null : (
            <div className="bf-field">
              <TextField
                label={COPY.leadId}
                value={draft.leadId}
                onChange={(leadId) => change({ leadId })}
                hint={picked && picked.id === draft.leadId ? picked.name : COPY.leadIdHint}
              />
              <button type="button" className="crm-linkbutton" style={{ justifySelf: "start" }} onClick={() => setPicking(true)}>
                {COPY.findLead}
              </button>
            </div>
          )}
        </div>
        {catalog.isLoading ? <p className="bf-field__hint" role="status" style={{ margin: 0 }}>{COPY.catalogLoading}</p> : null}
        {errors.length ? (
          <ul className="bf-error" role="alert">
            {errors.map((error) => <li key={error}>{error}</li>)}
          </ul>
        ) : null}
        {mutation.error ? <BookingFormFailure error={mutation.error} jobNo={String(mutation.variables?.payload.job_no ?? "")} /> : null}
        <div className="bf-actions">
          <div className="bf-actions__end">
            <button type="submit" className="crm-button crm-button--primary" disabled={mutation.isPending}>
              {mutation.isPending ? COPY.submitting : COPY.submit}
            </button>
          </div>
        </div>
      </form>
      {picking ? (
        <ChangeLeadPanel
          current={null}
          initialQuery={draft.jobNo.trim() || draft.customerPhone.trim() || null}
          onCancel={() => setPicking(false)}
          onChoose={(_leadType, lead) => {
            const id = getRecordId(lead);
            change({ leadId: id });
            setPicked({ id, name: leadName(lead) });
            setPicking(false);
          }}
        />
      ) : null}
    </CrmCard>
  );
}

/** Why nothing was saved: a job number that already has a booking links to it; anything else can simply be tried again. */
export function BookingFormFailure({ error, jobNo }: { error: Error; jobNo: string }) {
  const refused = error instanceof BookingRefusedError ? error : null;
  const existing = refused?.existingBookingId ? recordHref("booked_lead", refused.existingBookingId) : null;
  return (
    <div className="bf-note" role="alert">
      <p>{refused?.reason === "job_number_taken" ? COPY.jobTaken(jobNo) : `${COPY.failed} ${error.message}`}</p>
      {existing ? <p><Link href={existing} className="crm-link">{COPY.openExisting}</Link></p> : null}
      {refused ? null : <p>{COPY.retryHint}</p>}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: (ids: { id: string; "aria-describedby"?: string }) => ReactNode }) {
  const id = useId();
  return (
    <div className="bf-field">
      <label htmlFor={id} className="bf-field__label">{label}</label>
      {children({ id, "aria-describedby": hint ? `${id}-hint` : undefined })}
      {hint ? <span id={`${id}-hint`} className="bf-field__hint">{hint}</span> : null}
    </div>
  );
}

function TextField({ label, hint, value, onChange, ...input }: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "date" | "tel";
  inputMode?: "decimal";
  required?: boolean;
}) {
  return (
    <Field label={label} hint={hint}>
      {(ids) => <input {...ids} className="crm-input" value={value} onChange={(event) => onChange(event.target.value)} {...input} />}
    </Field>
  );
}

function SelectField({ label, hint, blank, value, options, onChange, required }: {
  label: string;
  hint?: string;
  blank: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <Field label={label} hint={hint}>
      {(ids) => (
        <select {...ids} className="crm-input" value={value} onChange={(event) => onChange(event.target.value)} required={required}>
          <option value="">{blank}</option>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      )}
    </Field>
  );
}
