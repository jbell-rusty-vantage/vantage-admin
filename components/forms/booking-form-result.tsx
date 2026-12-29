"use client";

import Link from "next/link";
import { useState } from "react";
import { Check } from "lucide-react";
import { LeadSuggestions } from "@/components/bookings/lead-suggestions";
import { useDashboardRole } from "@/components/layout/dashboard-role-context";
import { recordHref } from "@/components/operational/record-href";
import { SaveSheetReceipt, SheetWriteReceipt } from "@/components/records/sheet-write-receipt";
import { Notice } from "@/components/ui/crm/primitives";
import type { BookingFiled } from "@/lib/api/admin";
import type { BookingLeadSummary } from "@/lib/api/bookingLeads";
import { BOOKING_FORM_COPY as COPY } from "./booking-form-copy";
import { bookingResultView } from "./booking-form-fields";

/** Shown in place of the form: the sale is saved whatever happened with the lead. */
export function BookingResult({ filed, jobNo, referral, onAnother }: { filed: BookingFiled; jobNo: string; referral: boolean; onAnother: () => void }) {
  const canLink = useDashboardRole() === "owner";
  const [linkedNow, setLinkedNow] = useState<{ lead: BookingLeadSummary; result: unknown } | null>(null);
  const view = bookingResultView(filed, { referral, canLink, linkedNow: linkedNow?.lead });
  const { bookingId } = filed;
  return (
    <div className="bf" data-testid="booking-result">
      <Notice icon={Check} tone="green" title={view.title}>
        {view.facts ? <p>{view.facts}</p> : null}
        {view.differences.map((line) => <p key={line}>{line}</p>)}
        {view.warnings.map((line) => <p key={line}>{line}</p>)}
        {view.note ? <p>{view.note}</p> : null}
      </Notice>
      {bookingId ? (
        <LeadSuggestions
          suggestions={view.suggestions}
          bookingId={bookingId}
          jobNo={jobNo}
          canLink={canLink}
          onLinked={(lead, result) => setLinkedNow({ lead, result })}
        />
      ) : null}
      <div className="crm-toolbar">
        <Link href={(bookingId && recordHref("booked_lead", bookingId)) || "/bookings"} className="crm-button crm-button--quiet crm-button--sm">
          {COPY.viewBooking}
        </Link>
        <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={onAnother}>
          {COPY.another}
        </button>
      </div>
      {bookingId ? (
        linkedNow ? (
          <SaveSheetReceipt key="linked" result={linkedNow.result} record={{ entityModel: "BookedLead", entityId: bookingId }} />
        ) : (
          <SheetWriteReceipt key="saved" entityModel="BookedLead" entityId={bookingId} save={filed.sheetSync} />
        )
      ) : null}
    </div>
  );
}
