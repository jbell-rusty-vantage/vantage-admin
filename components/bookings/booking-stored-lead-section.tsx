"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { StatusBadge } from "@/components/data-table/status-badge";
import { Button } from "@/components/ui/button";
import { FeedbackMessage } from "@/components/ui/feedback";
import { DetailSection } from "@/components/record-detail/detail-section";
import {
  FormSubmittedGranotCards,
  originalLeadContact,
  GranotContactStatusChip,
  readGranotContactSnapshot,
} from "@/components/operational/form-lead-contacts";
import { useDashboardRole } from "@/components/layout/dashboard-role-context";
import { fetchAdminDetail, getRecordId, type AdminRecord } from "@/lib/api/admin";
import { SaveSheetReceipt } from "@/components/records/sheet-write-receipt";
import { fetchConnectLeadCandidates } from "@/lib/api/granotLifecycle";
import { queryKeys } from "@/lib/query/keys";
import { BOOKINGS_CONNECT_COPY } from "./bookings-copy";
import {
  bookingLeadRef,
  canConnectBookingToLead,
  isReferralBookingRecord,
  storedLeadChip,
} from "./booking-stored-lead";
import { ConnectLeadPanel } from "./connect-lead-panel";
import { LeadSuggestions } from "./lead-suggestions";

export function BookingStoredLeadSection({
  record,
  startOpen = false,
  embedded = false,
  readOnly = false,
}: {
  record: AdminRecord;
  startOpen?: boolean;
  embedded?: boolean;
  readOnly?: boolean;
}) {
  const role = useDashboardRole();
  const attached = bookingLeadRef(record);
  const allowConnect = role === "owner" && !readOnly && canConnectBookingToLead(record);
  const [open, setOpen] = useState(startOpen && allowConnect);
  const [notice, setNotice] = useState<string>();
  const [connected, setConnected] = useState<unknown>();
  const leadQuery = useQuery({
    queryKey: queryKeys.details.resource(
      attached?.model === "CallLead" ? "call-leads" : "form-leads",
      attached?.id ?? "",
    ),
    queryFn: () => fetchAdminDetail<AdminRecord>(
      attached?.model === "CallLead" ? "call-leads" : "form-leads",
      attached!.id,
    ),
    enabled: Boolean(attached),
  });
  const bookingId = getRecordId(record);
  // Optional help: while it loads, or if it fails, the section simply shows no suggestion.
  const suggestions = useQuery({
    queryKey: queryKeys.granotLifecycle.connectCandidates(bookingId),
    queryFn: () => fetchConnectLeadCandidates(bookingId),
    enabled: allowConnect && !attached,
    retry: false,
  });

  const content = (
    <div className={embedded ? "rp-connect" : "space-y-3"}>
      {attached ? (
        leadQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading stored lead…</p>
        ) : leadQuery.data ? (
          <AttachedLeadCards lead={leadQuery.data} model={attached.model} />
        ) : (
          <p className="text-sm text-muted-foreground">This booking has a stored lead.</p>
        )
      ) : isReferralBookingRecord(record) ? (
        <StatusBadge tone="muted">{BOOKINGS_CONNECT_COPY.referral}</StatusBadge>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{BOOKINGS_CONNECT_COPY.emptyState}</p>
          {!embedded && <StatusBadge tone="warning">{BOOKINGS_CONNECT_COPY.noStoredLead}</StatusBadge>}
          {allowConnect ? (
            <Button type="button" aria-expanded={open} variant={open ? "outline" : "default"} onClick={() => setOpen((value) => !value)}>
              {embedded && open ? "Close search" : BOOKINGS_CONNECT_COPY.connectALead}
            </Button>
          ) : null}
        </>
      )}
      {allowConnect && !attached && !notice ? (
        <LeadSuggestions
          suggestions={suggestions.data?.suggestions ?? []}
          bookingId={bookingId}
          jobNo={typeof record.job_no === "string" ? record.job_no : undefined}
          canLink
          onLinked={(_lead, result) => {
            setOpen(false);
            setNotice(result.owner_notice ?? BOOKINGS_CONNECT_COPY.success);
            setConnected(result);
          }}
        />
      ) : null}
      {notice ? <FeedbackMessage tone="success">{notice}</FeedbackMessage> : null}
      {notice && connected ? <SaveSheetReceipt result={connected} record={{ entityModel: "BookedLead", entityId: bookingId }} /> : null}
      {open && allowConnect && !attached ? (
        <ConnectLeadPanel
          record={record}
          onConnected={(ownerNotice, result) => {
            setOpen(false);
            setNotice(ownerNotice);
            setConnected(result);
          }}
        />
      ) : null}
    </div>
  );
  return embedded ? content : <DetailSection title={BOOKINGS_CONNECT_COPY.storedLead}>{content}</DetailSection>;
}

function attachedLeadName(lead: AdminRecord): string {
  const combined = [lead.first_name, lead.last_name].filter(Boolean).join(" ");
  if (typeof lead.name === "string" && lead.name.trim()) return lead.name;
  if (combined) return combined;
  return "Stored lead";
}

function AttachedLeadCards({
  lead,
  model,
}: {
  lead: AdminRecord;
  model: "FormLead" | "CallLead";
}) {
  const granot = readGranotContactSnapshot(lead);
  const name = attachedLeadName(lead);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold text-navy">{name}</p>
        <GranotContactStatusChip isCall={model === "CallLead"} snapshot={granot} omitEmpty />
      </div>
      {granot ? (
        <>
          <p className="text-sm text-muted-foreground">
            {model === "CallLead"
              ? BOOKINGS_CONNECT_COPY.contactCycle.callLine
              : BOOKINGS_CONNECT_COPY.contactCycle.line}
          </p>
          {granot.changed_since_match === true ? (
            <p className="text-sm text-muted-foreground">{BOOKINGS_CONNECT_COPY.contactCycle.changed}</p>
          ) : null}
        </>
      ) : null}
      <FormSubmittedGranotCards
        formSubmitted={originalLeadContact(lead, model === "CallLead")}
        granot={granot}
        isCall={model === "CallLead"}
      />
    </div>
  );
}

export function StoredLeadChip({ record }: { record: AdminRecord }) {
  const chip = storedLeadChip(record);
  if (!chip) return <span className="text-muted-foreground">—</span>;
  return <StatusBadge tone={chip.tone}>{chip.label}</StatusBadge>;
}
