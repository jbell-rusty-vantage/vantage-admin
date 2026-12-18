import { granotContactWarning, type GranotComparison } from "@/lib/granot-contact";
import type { ReactNode } from "react";
import { formatDate } from "@/components/data-table/formatters";
import { StatusBadge } from "@/components/data-table/status-badge";
import { DetailItem, DetailSection } from "@/components/record-detail/detail-section";
import type { AdminRecord } from "@/lib/api/admin";
import { cn } from "@/lib/utils";

const EMPTY = "—";

export const FORM_LEAD_CONTACTS_DESCRIPTION =
  "Compare the original form with the latest Granot contact. Updated in Granot means a previously recorded detail changed.";

export const CALL_LEAD_CONTACTS_DESCRIPTION =
  "Called shows the original call details. Granot keeps the current contact up to date. Only later changes to known details are flagged.";

export type ContactLeaves = {
  first_name?: unknown;
  last_name?: unknown;
  name?: unknown;
  phone_number?: unknown;
  email?: unknown;
};

export type GranotContactFacts = ContactLeaves & GranotComparison & {
  captured_at?: unknown;
};

export function readGranotContactSnapshot(
  record: AdminRecord,
): GranotContactFacts | null {
  const value = record.granot_contact_snapshot;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as GranotContactFacts;
}

export function GranotContactStatusChip({
  snapshot,
  isCall,
  omitEmpty = false,
}: {
  snapshot?: GranotContactFacts | null;
  isCall: boolean;
  omitEmpty?: boolean;
}) {
  const warning = granotContactWarning(snapshot, isCall);
  if (!snapshot) {
    return omitEmpty ? null : EMPTY;
  }

  const tooltip = chipTooltip(snapshot ?? null);
  return (
    <StatusBadge
      tone={warning ? "warning" : "muted"}
      className={tooltip ? "cursor-help" : undefined}
    >
      <span title={tooltip}>{warning ?? "Granot"}</span>
    </StatusBadge>
  );
}

export function GranotContactChip({ record, isCall }: { record: AdminRecord; isCall: boolean }) {
  return <GranotContactStatusChip isCall={isCall} snapshot={readGranotContactSnapshot(record)} />;
}

export function FormSubmittedGranotCards({
  formSubmitted,
  granot,
  showNameParts = false,
  emptyGranotHint,
  compact = false,
  isCall = false,
}: {
  formSubmitted: ContactLeaves;
  granot?: GranotContactFacts | null;
  showNameParts?: boolean;
  emptyGranotHint?: string;
  compact?: boolean;
  isCall?: boolean;
}) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2", compact && "gap-2")}>
      <ContactCard title={isCall ? "Called" : "Form submitted"} compact={compact}>
        <ContactField label="Name" value={formSubmitted.name} />
        {showNameParts ? (
          <>
            <ContactField label="First" value={formSubmitted.first_name} />
            <ContactField label="Last" value={formSubmitted.last_name} />
          </>
        ) : null}
        <ContactField label="Phone" value={formSubmitted.phone_number} />
        <ContactField label="Email" value={formSubmitted.email} />
        {!granot && emptyGranotHint ? (
          <p className="text-sm text-muted-foreground">{emptyGranotHint}</p>
        ) : null}
      </ContactCard>
      {granot ? (
        <ContactCard
          title="Granot"
          badge={granotContactWarning(granot, isCall)}
          compact={compact}
        >
          <ContactField label="Name" value={granot.name} />
          {showNameParts ? (
            <>
              <ContactField label="First" value={granot.first_name} />
              <ContactField label="Last" value={granot.last_name} />
            </>
          ) : null}
          <ContactField label="Phone" value={granot.phone_number} />
          <ContactField label="Email" value={granot.email} />
          <ContactField label="Recorded" value={formatRecordedDate(granot.captured_at)} />
        </ContactCard>
      ) : null}
    </div>
  );
}

export function originalLeadContact(record: AdminRecord, isCall: boolean): ContactLeaves {
  const original = record.ingested_contact_snapshot;
  return isCall && original && typeof original === "object" && !Array.isArray(original)
    ? original as ContactLeaves
    : record as ContactLeaves;
}

export function FormLeadContactsSection({
  record,
  isCall = false,
  description = FORM_LEAD_CONTACTS_DESCRIPTION,
}: {
  record: AdminRecord;
  isCall?: boolean;
  description?: string;
}) {
  const snapshot = readGranotContactSnapshot(record);

  return (
    <DetailSection title="Contacts" description={description}>
      <FormSubmittedGranotCards
        formSubmitted={originalLeadContact(record, isCall)}
        granot={snapshot}
        showNameParts
        emptyGranotHint="No Granot contact yet"
        isCall={isCall}
      />
      {isCall && Array.isArray(record.granot_contact_history) && record.granot_contact_history.length > 0 && (
        <details className="mt-3 text-sm">
          <summary>Previous Granot contacts ({record.granot_contact_history.length})</summary>
          {[...record.granot_contact_history].reverse().map((card, index) => (
            <p key={index} className="mt-2">
              {[formatRecordedDate(card.captured_at), card.name, card.phone_number, card.email].filter(Boolean).join(" · ")}
            </p>
          ))}
        </details>
      )}
    </DetailSection>
  );
}

export function CallLeadContactsSection({ record }: { record: AdminRecord }) {
  return (
    <FormLeadContactsSection
      record={record}
      isCall
      description={CALL_LEAD_CONTACTS_DESCRIPTION}
    />
  );
}

function ContactCard({
  title,
  badge,
  compact,
  children,
}: {
  title: string;
  badge?: string;
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("rounded-md border p-3", compact && "p-2")}>
      <div className={cn("mb-3 flex flex-wrap items-center gap-2", compact && "mb-2")}>
        <h4 className="text-sm font-medium">{title}</h4>
        {badge ? <StatusBadge tone="warning">{badge}</StatusBadge> : null}
      </div>
      <dl className={cn("grid gap-3", compact && "gap-2")}>{children}</dl>
    </div>
  );
}

function ContactField({ label, value }: { label: string; value: unknown }) {
  return <DetailItem label={label} value={displayLeaf(value)} />;
}

function displayLeaf(value: unknown): string {
  if (value == null || value === "") {
    return EMPTY;
  }
  const text = String(value).trim();
  return text || EMPTY;
}

function formatRecordedDate(value: unknown): string {
  if (value == null || value === "") {
    return EMPTY;
  }
  if (value instanceof Date) {
    return formatDate(value);
  }
  if (typeof value === "string") {
    return formatDate(value);
  }
  return EMPTY;
}

function chipTooltip(snapshot: GranotContactFacts | null): string | undefined {
  if (!snapshot) {
    return undefined;
  }
  const parts = [displayLeaf(snapshot.name), displayLeaf(snapshot.phone_number)].filter(
    (part) => part !== EMPTY,
  );
  return parts.length ? parts.join(" · ") : undefined;
}
