"use client";
/**
 * Form–Call pair on a lead record (Owner 2026-12-19; server `docs/knowledge/lead-lifecycle/form-call-siblings.md`).
 * Shown on both the Form and the Call: the other half of the pair, both job numbers, which lead holds the booking,
 * and "Move to the original Form" when the sale was filed on the Call. Owner-only (the pair read is Owner-only).
 */
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { MoveToOriginalFormButton } from "@/components/intakes/form-call-pair-card";
import { leadHref, recordHref } from "@/components/operational/record-href";
import { RecordBox, RecordLine } from "@/components/records/record-page";
import { Pill } from "@/components/ui/crm/primitives";
import { fetchLeadFormCallPair, type LeadFormCallPair } from "@/lib/api/granotLifecycle";
import type { LeadKind } from "@/lib/api/leads";

export const FORM_CALL_PAIR_COPY = {
  title: "Form–Call pair · same customer",
  hint: "Same phone and source company. The original Form is the lead that gets the booking.",
  form: "Original Form",
  call: "Call (Duplicate Calls)",
  jobs: "Granot jobs",
  booking: "Booking",
  bookedOnForm: "On the original Form",
  bookedViaForm: "Booked through the original Form",
  bookedOnCall: "On the Call",
  notBooked: "Not booked",
  secondJob: "Second Granot job",
  open: "Open →",
  openBooking: "Open booking →",
} as const;

/** What the Booking line says for a pair (pure, tested). */
export function pairBookingState(pair: LeadFormCallPair): { label: string; bookingId: string | null } {
  if (pair.call_booking_id) return { label: FORM_CALL_PAIR_COPY.bookedOnCall, bookingId: pair.call_booking_id };
  if (pair.form_booking_id && pair.call_booked_via) return { label: FORM_CALL_PAIR_COPY.bookedViaForm, bookingId: pair.form_booking_id };
  if (pair.form_booking_id) return { label: FORM_CALL_PAIR_COPY.bookedOnForm, bookingId: pair.form_booking_id };
  return { label: FORM_CALL_PAIR_COPY.notBooked, bookingId: null };
}

export function FormCallPairBox({ kind, id }: { kind: LeadKind; id: string }) {
  const c = FORM_CALL_PAIR_COPY;
  const pair = useQuery({
    queryKey: ["form-call-pair", kind, id],
    queryFn: () => fetchLeadFormCallPair(kind === "form" ? "FormLead" : "CallLead", id),
  });
  const data = pair.data;
  if (!data) return null;
  const booking = pairBookingState(data);
  return (
    <RecordBox title={c.title} icon="verification" testId="lead-record-form-call-pair" wide>
      <small>{c.hint}</small>
      <RecordLine label={c.form}>
        {kind === "form" ? "This lead" : <Link className="crm-link" href={leadHref("form", data.form_lead_id)}>{c.open}</Link>}
      </RecordLine>
      <RecordLine label={c.call}>
        {kind === "call" ? "This lead" : <Link className="crm-link" href={leadHref("call", data.call_lead_id, { duplicate: true })}>{c.open}</Link>}
      </RecordLine>
      <RecordLine label={c.jobs}>
        Form #{data.form_job_no ?? "—"} · Call #{data.call_job_no ?? "—"}{" "}
        {data.jobs_differ ? <Pill variant="amber">{c.secondJob}</Pill> : null}
      </RecordLine>
      <RecordLine label={c.booking}>
        {booking.label}
        {booking.bookingId ? (
          <>
            {" · "}
            <Link className="crm-link" href={recordHref("booked_lead", booking.bookingId) ?? "/bookings"}>{c.openBooking}</Link>
          </>
        ) : null}
      </RecordLine>
      {data.call_booking_id && data.call_booking_revision !== null ? (
        <MoveToOriginalFormButton bookingId={data.call_booking_id} bookingRevision={data.call_booking_revision} onMoved={() => void pair.refetch()} />
      ) : null}
    </RecordBox>
  );
}
