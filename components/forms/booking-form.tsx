"use client";

import { ChangeLeadPanel } from "@/components/bookings/book-lead-flow";
import { createAttemptKeys, withSubmissionId, leadJobNo } from "@/components/bookings/book-lead-model";
import { leadName } from "@/components/leads/lead-card-model";
import { BookingContactOptions } from "./booking-contact-options";
import { getRecordId, type AdminRecord } from "@/lib/api/admin";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FilterField } from "@/components/filters/filter-field";
import { SelectFilter } from "@/components/filters/select-filter";
import { BOOKING_FORM_COPY } from "@/components/forms/booking-form-copy";
import {
  getPreciseBookingFormMissingFields,
  readOwnerCreateReconciliationCaseId,
} from "@/components/forms/booking-form-fields";
import { createBookingFromSource, createLeadlessBooking, createReferralBooking } from "@/lib/api/admin";
import {
  fetchLeadSourceCompanies,
  toLeadSourceCompanyOptions,
} from "@/lib/api/sourceCompanies";
import { useCatalogOptions } from "@/lib/api/use-catalog-options";
import {
  isReferralSourceCompany,
  LOCAL_TYPE_OPTIONS,
  REFERRAL_SOURCE_COMPANY,
  SOURCE_COMPANY_OPTIONS,
} from "@/lib/constants/domain";
import { parseMoneyInput } from "@/lib/booking/parseMoneyInput";
import { floridaCalendarDateInputValue } from "@/lib/floridaTime";
import { queryKeys } from "@/lib/query/keys";

type LeadType = "FormLead" | "CallLead" | "Referral" | "Leadless";
type BookingMode = "source" | "referral" | "leadless";
type FormMessage = {
  tone: "success" | "error" | "info";
  text: string;
};

function today() {
  return floridaCalendarDateInputValue();
}

function asMoney(value: string): number | undefined {
  return parseMoneyInput(value);
}

function getString(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

function isReferralMode(leadType: LeadType, sourceCompany: string): boolean {
  return leadType === "Referral" || isReferralSourceCompany(sourceCompany);
}

function getBookingMode(leadType: LeadType, sourceCompany: string): BookingMode {
  if (leadType === "Leadless") {
    return "leadless";
  }
  if (isReferralMode(leadType, sourceCompany)) {
    return "referral";
  }
  return "source";
}

async function submitBooking(payload: Record<string, unknown>, mode: BookingMode) {
  if (mode === "referral") {
    return createReferralBooking(payload);
  }
  if (mode === "leadless") {
    return createLeadlessBooking(payload);
  }
  return createBookingFromSource(payload);
}

export function BookingForm() {
  const searchParams = useSearchParams();
  const [attempt] = useState(() => createAttemptKeys());
  const [picker, setPicker] = useState(false);
  const [selected, setSelected] = useState<AdminRecord | null>(null);
  const queryClient = useQueryClient();
  const [leadType, setLeadType] = useState<LeadType>(
    searchParams.get("lead_type") === "CallLead" ? "CallLead" : "FormLead",
  );
  const [sourceCompany, setSourceCompany] = useState("");
  const [message, setMessage] = useState<FormMessage | null>(null);
  const catalog = useCatalogOptions();
  const bookingMode = getBookingMode(leadType, sourceCompany);
  const referralMode = bookingMode === "referral";
  const leadlessMode = bookingMode === "leadless";
  const sourceCompaniesQuery = useQuery({
    queryKey: queryKeys.sourceCompanies.list(false),
    queryFn: () => fetchLeadSourceCompanies(),
    staleTime: 5 * 60 * 1000,
  });
  const sourceCompanyOptions = useMemo(
    () =>
      withReferralSourceOption(
        toLeadSourceCompanyOptions(sourceCompaniesQuery.data),
        SOURCE_COMPANY_OPTIONS,
      ),
    [sourceCompaniesQuery.data],
  );
  const mutation = useMutation({
    mutationFn: ({ payload, bookingMode: mode }: { payload: Record<string, unknown>; bookingMode: BookingMode }) =>
      submitBooking(payload, mode),
    onSuccess: async (data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.lists.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.details.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.search.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all }),
      ]);
      const caseId = readOwnerCreateReconciliationCaseId(data);
      if (caseId || variables.bookingMode === "leadless") {
        setMessage({
          tone: "success",
          text: BOOKING_FORM_COPY.successPending,
        });
        return;
      }
      setMessage({
        tone: "success",
        text:
          variables.bookingMode === "referral"
            ? BOOKING_FORM_COPY.successReferral
            : BOOKING_FORM_COPY.successLinked,
      });
    },
    onError: (error) =>
      setMessage({
        tone: "error",
        text: error instanceof Error ? `Booking failed: ${error.message}` : "Booking failed. No booking was created.",
      }),
  });
  const initial = useMemo(
    () => ({
      form_lead_id: searchParams.get("lead_id") ?? "",
      call_phone_number: searchParams.get("call_phone_number") ?? "",
      call_job_no: searchParams.get("call_job_no") ?? "",
    }),
    [searchParams],
  );

  const [callJob, setCallJob] = useState(initial.call_job_no);
  const [formId, setFormId] = useState(initial.form_lead_id);
  const [customer, setCustomer] = useState({ name: "", phone: "" });

  function handleLeadTypeChange(value: string) {
    const nextLeadType =
      value === "CallLead"
        ? "CallLead"
        : value === "Referral"
          ? "Referral"
          : value === "Leadless"
            ? "Leadless"
            : "FormLead";
    setSelected(null);
    setCustomer({ name: "", phone: "" });
    setCallJob("");
    setFormId("");
    setLeadType(nextLeadType);
    if (nextLeadType === "Referral") {
      setSourceCompany(REFERRAL_SOURCE_COMPANY);
    } else {
      setSourceCompany("");
    }
    setMessage(null);
  }

  function handleSourceCompanyChange(value: string) {
    setCustomer({ name: "", phone: "" });
    setSourceCompany(value);
    if (isReferralSourceCompany(value)) {
      setSelected(null);
      setLeadType("Referral");
    } else if (leadType === "Referral") {
      setLeadType("FormLead");
    }
    setMessage(null);
  }

  if (message?.tone === "success") {
    return <div role="status" className="space-y-4">
      <p>{message.text}</p>
      <Link className="crm-link" href="/bookings">View bookings</Link>
      <Button type="button" onClick={() => {
        attempt.clear();
        handleLeadTypeChange("FormLead");
      }}>Record another booking</Button>
    </div>;
  }

  return (
    <>
    {picker && <ChangeLeadPanel current={null} onCancel={() => setPicker(false)} onChoose={(kind, lead) => {
      handleLeadTypeChange(kind);
      setSelected(lead);
      setCallJob(leadJobNo(lead));
      setFormId(getRecordId(lead));
      setSourceCompany(kind === "CallLead" && typeof lead.source_company === "string" ? lead.source_company : "");
      setPicker(false);
    }} />}
    <form
      className="space-y-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (mutation.isPending) return;
        const formData = new FormData(event.currentTarget);
        const bookDate = getString(formData, "book_date");
        const agent = getString(formData, "agent");
        const merchant = getString(formData, "merchant");
        const binderAmount = getString(formData, "binder_amount");
        const depositAmount = getString(formData, "deposit_amount");
        const binder = asMoney(binderAmount);
        const deposit = asMoney(depositAmount);
        const customerName = getString(formData, "customer_name");
        const customerPhone = getString(formData, "customer_phone");
        const formLeadId = getString(formData, "form_lead_id");
        const callPhoneNumber = getString(formData, "call_phone_number");
        const sourceCompanyOverride = getString(formData, "source_company");
        const submissionMode = getBookingMode(leadType, sourceCompanyOverride);
        const isReferralSubmission = submissionMode === "referral";
        const isLeadlessSubmission = submissionMode === "leadless";
        const jobNo = isReferralSubmission || isLeadlessSubmission
          ? getString(formData, "job_no")
          : getString(formData, leadType === "FormLead" ? "job_no" : "call_job_no");
        const missingFields = getPreciseBookingFormMissingFields({
          bookDate,
          agent,
          merchant,
          binderAmount,
          depositAmount,
          jobNo,
          customerName,
          sourceCompany: sourceCompanyOverride,
          formLeadId,
          mode: submissionMode,
          leadType,
        });

        if (submissionMode === "source" && customerPhone && !customerName) {
          setMessage({ tone: "error", text: "Enter the customer name to use this phone number for the booking." });
          return;
        }
        if (missingFields.length > 0) {
          setMessage({
            tone: "error",
            text: `${BOOKING_FORM_COPY.missingFieldsPrefix} ${missingFields.join(", ")} ${BOOKING_FORM_COPY.missingFieldsSuffix}`,
          });
          return;
        }

        if (binder === undefined || deposit === undefined) {
          setMessage({
            tone: "error",
            text: "Binder and deposit amounts must be valid numbers. A leading $ is allowed.",
          });
          return;
        }

        const splitAgent = getString(formData, "split_agent");
        if (splitAgent && splitAgent === agent) {
          setMessage({ tone: "error", text: "Choose a different split agent." });
          return;
        }
        const sharedBookingFields = {
          book_date: bookDate,
          agent,
          split_agent: splitAgent || undefined,
          deposit_amount: deposit,
          merchant,
        };

        let payload: Record<string, unknown>;
        if (isReferralSubmission) {
          const local = getString(formData, "local");
          payload = {
            ...sharedBookingFields,
            job_no: jobNo,
            customer_name: customerName,
            customer_phone: customerPhone || undefined,
            total_binder_amount: binder,
            local: local || undefined,
          };
        } else if (isLeadlessSubmission) {
          const local = getString(formData, "local");
          payload = {
            ...sharedBookingFields,
            job_no: jobNo,
            source_company: sourceCompanyOverride,
            customer_name: customerName || undefined,
            customer_phone: customerPhone || undefined,
            total_binder_amount: binder,
            local: local || undefined,
          };
        } else {
          const base = {
            lead_type: leadType,
            require_unbooked_lead: true,
            ...sharedBookingFields,
            binder_amount: binder,
            source_company: sourceCompanyOverride || undefined,
            customer_name: customerName || undefined,
            customer_phone: customerPhone || undefined,
          };
          payload =
            leadType === "FormLead"
              ? {
                  ...base,
                  form_lead_id: formLeadId,
                  job_no_override_reason: getString(formData, "job_no_override_reason") || undefined,
                  job_no: jobNo,
                }
              : {
                  ...base,
                  call_job_no: jobNo,
                  call_phone_number: callPhoneNumber,
                };
        }

        setMessage(null);
        mutation.mutate({ payload: withSubmissionId({ mode: submissionMode, payload }, attempt.keyFor), bookingMode: submissionMode });
      }}
    >

      <section className="rounded-lg border bg-background p-4">
        <h2 className="text-sm font-semibold">1. Lead Source</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {BOOKING_FORM_COPY.leadSourceHint}
        </p>
        {!referralMode && !leadlessMode && <div className="mt-3 flex items-center gap-3">
          <Button type="button" variant="outline" onClick={() => setPicker(true)}>Find a lead</Button>
          {selected && <span>{leadName(selected)} · {leadJobNo(selected) || "No job number"}</span>}
        </div>}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <FilterField label="Lead type">
            <SelectFilter
              value={leadType}
              options={[
                { value: "FormLead", label: "Form Lead" },
                { value: "CallLead", label: "Call Lead" },
                { value: "Referral", label: "Referral" },
                { value: "Leadless", label: "Leadless" },
              ]}
              onChange={handleLeadTypeChange}
            />
          </FilterField>
          <FilterField label="Source company">
            <select
              name="source_company"
              value={sourceCompany}
              required={leadlessMode}
              onChange={(event) => handleSourceCompanyChange(event.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">{leadlessMode ? "Choose source company" : "No override"}</option>
              {sourceCompanyOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </FilterField>
          <div className="contents" key={leadType + (selected ? getRecordId(selected) : "")}>
          {referralMode || leadlessMode ? (
            <FilterField label="Job number">
              <Input name="job_no" required />
            </FilterField>
          ) : leadType === "FormLead" ? (
            <>
              <FilterField label="Form lead Mongo ID">
                <Input name="form_lead_id" readOnly={!!selected} value={formId} onChange={event => { setFormId(event.target.value); setCustomer({ name: "", phone: "" }); }} required />
              </FilterField>
              <FilterField label="Job number">
                <Input name="job_no" defaultValue={leadJobNo(selected)} required />
              </FilterField>
              <FilterField label="Reason if job number differs (10–500 characters)">
                <Input name="job_no_override_reason" maxLength={500} />
              </FilterField>
            </>
          ) : (
            <>
              <FilterField label="Call job number">
                <Input name="call_job_no" readOnly={!!leadJobNo(selected)} value={callJob} onChange={event => { setCallJob(event.target.value); setCustomer({ name: "", phone: "" }); }} required />
              </FilterField>
              <FilterField label="Call phone number">
                <Input name="call_phone_number" defaultValue={selected ? String(selected.phone_number ?? "") : initial.call_phone_number} />
                <p className="text-xs text-muted-foreground">{BOOKING_FORM_COPY.callPhoneHint}</p>
              </FilterField>
            </>
          )}
          </div>
        </div>
      </section>

      <section className="rounded-lg border bg-background p-4">
        <h2 className="text-sm font-semibold">2. Booking Details</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <FilterField label="Book date">
            <Input name="book_date" type="date" defaultValue={today()} required />
          </FilterField>
          <FilterField label="Primary agent">
            <select name="agent" required className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" defaultValue="">
              <option value="">Choose agent</option>
              {catalog.agentOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="Split agent">
            <select name="split_agent" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">No split</option>
              {catalog.agentOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="Binder amount">
            <Input name="binder_amount" inputMode="decimal" required />
          </FilterField>
          <FilterField label="Deposit amount">
            <Input name="deposit_amount" inputMode="decimal" required />
          </FilterField>
          <FilterField label="Merchant">
            <select name="merchant" required className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">Choose merchant</option>
              {catalog.merchantOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </FilterField>
          {catalog.isLoading ? (
            <p className="text-sm text-muted-foreground sm:col-span-2">
              Loading active agents and merchants...
            </p>
          ) : null}
          {referralMode || leadlessMode ? (
            <FilterField label="Local type">
              <select name="local" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">Leave blank</option>
                {LOCAL_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </FilterField>
          ) : null}
        </div>
      </section>

      <section className="rounded-lg border bg-background p-4">
        <h2 className="text-sm font-semibold">3. Customer</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {referralMode
            ? "Customer name is required for referral bookings. Phone is optional and used for customer upsert when provided."
            : leadlessMode
              ? "Optional customer contact for the standalone booking. When a customer name is provided, the backend upserts and links the customer record."
            : "Choose a contact or enter a different name and phone for this booking. This leaves the lead and Granot unchanged."}
        </p>
        {bookingMode === "source" && (
          <BookingContactOptions
            isCall={leadType === "CallLead"}
            selected={selected}
            source={sourceCompany}
            lookup={leadType === "CallLead" ? callJob : formId}
            onChoose={setCustomer}
          />
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <FilterField label="Customer name">
            <Input name="customer_name" required={referralMode} value={customer.name} onChange={e => setCustomer({ ...customer, name: e.target.value })} />
          </FilterField>
          <FilterField label="Customer phone">
            <Input name="customer_phone" type="tel" value={customer.phone} onChange={e => setCustomer({ ...customer, phone: e.target.value })} />
          </FilterField>
        </div>
      </section>

      <section className="rounded-lg border bg-muted/40 p-4 text-sm">
        Check the job number and amounts before submitting. Call leads match by exact job number and compatible source. Unmatched bookings are saved for review.
      </section>

      {message && <p role="alert">{message.text}</p>}
      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending
          ? referralMode
            ? "Creating referral booking..."
            : leadlessMode
              ? "Creating leadless booking..."
              : "Creating booking..."
          : referralMode
            ? "Create referral booking"
            : leadlessMode
              ? "Create leadless booking"
              : "Create booking"}
      </Button>
    </form>
    </>
  );
}

function withReferralSourceOption<TOption extends { value: string; label: string }>(
  preferred: TOption[],
  fallback: readonly TOption[],
): readonly TOption[] {
  const options = preferred.length > 0 ? [...preferred] : [...fallback];
  const referralOption = SOURCE_COMPANY_OPTIONS.find((option) =>
    isReferralSourceCompany(option.value),
  );
  if (referralOption && !options.some((option) => isReferralSourceCompany(option.value))) {
    options.push(referralOption as TOption);
  }
  return options;
}
