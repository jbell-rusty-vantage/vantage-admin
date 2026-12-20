"use client";
/**
 * A lead's full page (Linked Leads and Bookings mockup; Owner, December 17): ← Back to Leads and ← n / N → through
 * the Leads list it came from (same filters, same merged form and call order, crossing list pages), the name with
 * priority and lead status, a copyable Job #, "Received … · Form/Call", then Overview · Messages · Job timeline ·
 * Source & IDs (and Edit where the record may be edited). It reuses the record panel's sections; nothing new is read.
 */
import { salesIntelligenceReturnHref } from "@/components/sales-intelligence/lib/official-record";
import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FieldProof, useFieldCheck } from "@/components/records/field-proof";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDashboardRole } from "@/components/layout/dashboard-role-context";
import { operationalConfigs, withFacetOptions } from "@/components/operational/operational-configs";
import { RelatedRecordsActions, WorkflowActions } from "@/components/operational/operational-actions";
import { EditForm, formatSalesRep, SourceTab, summaryLinkedFacts } from "@/components/operational/operational-detail-panel";
import { CallLeadContactsSection, FormLeadContactsSection, GranotContactChip, readGranotContactSnapshot } from "@/components/operational/form-lead-contacts";
import { LeadMessageSection } from "@/components/operational/lead-message-section";
import { formatDate, getValue, stringValue } from "@/components/operational/operational-helpers";
import { leadPageHref, LEADS_PATH } from "@/components/operational/record-href";
import { listQuery, recordStep } from "@/components/records/record-nav";
import { RecordBox, RecordLine, RecordPageFrame, type RecordTab } from "@/components/records/record-page";
import { formatPhone, formatRelative } from "@/components/ui/crm/format";
import { Pill, ReadFailure, SkeletonLine } from "@/components/ui/crm/primitives";
import { fetchAdminDetail, getRecordId, type AdminRecord } from "@/lib/api/admin";
import { useFacetOptions } from "@/lib/api/facets";
import { fetchJobNumberTimeline } from "@/lib/api/jobNumberTimeline";
import type { LeadKind } from "@/lib/api/leads";
import { queryKeys } from "@/lib/query/keys";
import { RecordTimeline } from "@/components/records/record-timeline";
import { bookHref, canBook, estimateText, isDuplicate, leadName, leadSmsEvidence, leadStatus, priorityLabel, routeText, sourceCompanyText } from "./lead-card-model";
import { parseLeadsUrl } from "./leads-url";
import { useLeadPipeline } from "./use-lead-pipeline";
import { FormCallPairBox } from "./form-call-pair-box";

export type LeadRecordTabKey = "overview" | "messages" | "timeline" | "source" | "edit";

export const LEAD_RECORD_COPY = {
  back: "Back to Leads",
  overview: "Overview",
  messages: "Messages",
  timeline: "Job timeline",
  source: "Source & IDs",
  edit: "Edit",
  contact: "Contact",
  leadMessage: "Lead message",
  viewSms: "View SMS",
  receiver: "Receiver agent",
  move: "Move details",
  route: "Route",
  moveDate: "Move date",
  moveSize: "Move size",
  estimate: "Estimate",
  outreach: "Outreach",
  outreachHint: "Outreach status, last activity and callbacks live in the Outreach Desk.",
  openDesk: "Open the Outreach Desk",
  verification: "Source and verification",
  linked: "Linked records",
  sheetRows: "Sheet rows",
  noSheetRows: "No sheet row recorded yet.",
  verify: "Verify in Master Sheet",
  verifying: "Checking the sheet…",
  verifyFailed: "The row check didn't finish. Try again.",
  identifiers: "Record identifiers",
  technical: "Technical IDs",
  jobNumber: "Job number",
  recordType: "Record type",
  mongoId: "Mongo ID",
  agentId: "Receiver agent ID",
  twilioSid: "Twilio message SID",
  noJob: "This lead has no job number, so there is no job timeline yet.",
  notFound: "This lead could not be read.",
  received: (when: string, kind: string) => `Received ${when} · ${kind}`,
  form: "Form",
  call: "Call",
  hiddenFromSheets: "Hidden from sheets",
  duplicate: "Duplicate · read only",
} as const;

/** The tabs a lead shows, in the mockup's order; Edit only where the record panel allowed editing. */
export function leadRecordTabs(record: AdminRecord, options: { canEdit: boolean }): RecordTab<LeadRecordTabKey>[] {
  const c = LEAD_RECORD_COPY;
  return [
    { key: "overview", label: c.overview },
    { key: "messages", label: c.messages },
    { key: "timeline", label: c.timeline },
    { key: "source", label: c.source },
    ...(options.canEdit && !isDuplicate(record) ? [{ key: "edit" as const, label: c.edit }] : []),
  ];
}

export function parseLeadRecordTab(value: string | null | undefined, tabs: readonly RecordTab<LeadRecordTabKey>[]): LeadRecordTabKey {
  return tabs.some((tab) => tab.key === value) ? (value as LeadRecordTabKey) : "overview";
}

/** Copyable value (mono), for job numbers and technical IDs. */
function Copyable({ value }: { value: string }) {
  return <span className="rp-copy">{value}</span>;
}

/** "Row 812" once written with a row, "written" without one, else the write's state. */
export function sheetRowState(row: Record<string, unknown>): string {
  if (row.status === "synced") return row.row_number ? `Row ${Number(row.row_number).toLocaleString("en-US")}` : "written";
  if (row.status === "failed") return "write failed";
  return "waiting";
}

/** The record's stored sheet rows and, for the Owner, the on-demand Master Sheet check. */
export function LeadSheetProof({ record, model, canVerify }: { record: AdminRecord; model: "FormLead" | "CallLead" | "BookedLead" | "CancelledLead"; canVerify: boolean }) {
  const c = LEAD_RECORD_COPY;
  const rows = Array.isArray(record.sheet_sync) ? (record.sheet_sync as Array<Record<string, unknown>>) : [];
  const targets = {
    FormLead: ["master_forms","master_bad_leads","master_duplicates"],
    CallLead: ["master_calls","master_duplicate_calls","master_bad_calls"],
    BookedLead: ["master_booked"],
    CancelledLead: ["master_cancelled"],
  };
  const verify = useFieldCheck(model,getRecordId(record));
  return (
    <>
      {canVerify && verify.item?.live ? <FieldProof live={verify.item.live} /> : <>
        <RecordLine label="Saved write">
          {rows.filter(row=>targets[model].includes(String(row.target))).map(row=>String(row.tab_name)+" · "+sheetRowState(row)).join(" · ") || "No saved write status"}
        </RecordLine>
        {canVerify && <RecordLine label="Live fields">Not checked</RecordLine>}
      </>}
      {rows.filter(row=>String(row.target).startsWith("source_")).map((row,i)=><RecordLine key={i} label="Source company">{String(row.tab_name)} · {sheetRowState(row)}</RecordLine>)}
      {verify.isError ? <small role="alert">{c.verifyFailed}</small> : null}
      {canVerify ? (
        <div>
          <button type="button" className="crm-button crm-button--quiet crm-button--sm rp-verify" disabled={verify.isPending} onClick={() => verify.mutate()} data-testid="record-verify">
            {verify.isPending ? c.verifying : c.verify}
          </button>
        </div>
      ) : null}
    </>
  );
}

export function LeadBookingAction({ record, kind }: { record: AdminRecord; kind: LeadKind }) {
  return canBook(record) ? (
    <Link className="crm-button crm-button--primary" href={bookHref(kind, record)}>Book this lead</Link>
  ) : null;
}

function LeadContact({ record, kind }: { record: AdminRecord; kind: LeadKind }) {
  return (
    <>
      <RecordLine label="Phone">{formatPhone(record.phone_number) || "—"}</RecordLine>
      <RecordLine label="Email">{stringValue(record.email) || "—"}</RecordLine>
      {readGranotContactSnapshot(record) && <GranotContactChip record={record} isCall={kind === "call"} />}
      <details className="rp-ids">
        <summary>{kind === "form" ? "Form submitted" : "Called"} and Granot contact</summary>
        {kind === "form" ? <FormLeadContactsSection record={record} /> : <CallLeadContactsSection record={record} />}
      </details>
    </>
  );
}

/** The Overview, Messages, Source & IDs sections for a loaded lead. Pure over props so role tests render it. */
export function LeadRecordSections({
  record,
  kind,
  tab,
  isOwner,
  granularityLabelByKey,
  onTab,
  onSaved,
}: {
  record: AdminRecord;
  kind: LeadKind;
  tab: Exclude<LeadRecordTabKey, "timeline" | "edit">;
  isOwner: boolean;
  granularityLabelByKey?: ReadonlyMap<string, string>;
  onTab: (tab: LeadRecordTabKey) => void;
  onSaved?: () => void;
}) {
  const c = LEAD_RECORD_COPY;
  const uiResource = kind === "form" ? (isDuplicate(record) ? "duplicate-form-leads" : "form-leads") : isDuplicate(record) ? "duplicate-call-leads" : "call-leads";
  const model = kind === "form" ? "FormLead" : "CallLead";
  const sms = leadSmsEvidence(record);
  const linked = summaryLinkedFacts(uiResource, record);
  if (tab === "messages") {
    return (
      <>
        <RecordBox title="Lead SMS" icon="sms" testId="lead-record-sms">
          <RecordLine label="Sent">
            <span data-sms={sms.key}>{sms.label}</span>
          </RecordLine>
          <LeadMessageSection record={record} />
        </RecordBox>
        <RecordBox title={c.contact} icon="contact"><LeadContact record={record} kind={kind} /></RecordBox>
      </>
    );
  }
  if (tab === "source") {
    const receiverId = stringValue(getValue(record, "receiver_agent")) ?? stringValue(getValue(record, "receiver_agent._id"));
    const sid = stringValue(getValue(record, "sms_message.twilio_message_sid"));
    return (
      <>
        <RecordBox title="Source" icon="source" testId="lead-record-source">
          <SourceTab uiResource={uiResource} record={record} granularityLabelByKey={granularityLabelByKey} />
          <RecordLine label="Sheet visibility">{record.no_sync === true ? c.hiddenFromSheets : "Visible"}</RecordLine>
          <LeadSheetProof record={record} model={model} canVerify={isOwner} />
        </RecordBox>
        <RecordBox title={c.identifiers} icon="ids" testId="lead-record-ids">
          <RecordLine label={c.jobNumber}>{stringValue(record.job_no) ? <Copyable value={stringValue(record.job_no)!} /> : "—"}</RecordLine>
          <RecordLine label={c.recordType}>{model}</RecordLine>
          <details className="rp-ids">
            <summary>{c.technical}</summary>
            <RecordLine label={c.mongoId}>
              <Copyable value={getRecordId(record)} />
            </RecordLine>
            {receiverId ? (
              <RecordLine label={c.agentId}>
                <Copyable value={receiverId} />
              </RecordLine>
            ) : null}
            {sid ? (
              <RecordLine label={c.twilioSid}>
                <Copyable value={sid} />
              </RecordLine>
            ) : null}
          </details>
        </RecordBox>
      </>
    );
  }
  const route = routeText(record);
  const estimate = estimateText(record);
  const moveSize = stringValue(record.move_size);
  return (
    <>
      <div className="rp-actions">
        <WorkflowActions uiResource={uiResource} record={record} readOnly={isDuplicate(record)} embedded onSaved={onSaved} />
        <RelatedRecordsActions uiResource={uiResource} record={record} embedded />
      </div>
      <div className="rp-column">
        <RecordBox title={c.move} icon="move" testId="lead-record-move">
          <RecordLine label={c.route}>{route ?? "—"}</RecordLine>
          <div className="rp-facts">
            <RecordLine label={c.moveDate}>{record.move_date ? formatDate(record.move_date) : "—"}</RecordLine>
            <RecordLine label={c.moveSize}>{moveSize ?? "—"}</RecordLine>
            <RecordLine label={c.estimate}>{estimate ?? "—"}</RecordLine>
          </div>
        </RecordBox>
        <RecordBox title={c.outreach} icon="outreach" testId="lead-record-outreach">
          <small>{c.outreachHint}</small>
          <div>
            <Link className="crm-link" href="/outreach-desk">
              {c.openDesk} →
            </Link>
          </div>
        </RecordBox>
      </div>
      <div className="rp-column">
        <RecordBox title={c.contact} icon="contact" testId="lead-record-contact">
          <LeadContact record={record} kind={kind} />
          <RecordLine label={c.leadMessage}>
            <span data-sms={sms.key}>{sms.label}</span>{" "}
            <button type="button" className="crm-link" onClick={() => onTab("messages")}>
              {c.viewSms}
            </button>
          </RecordLine>
          <RecordLine label={c.receiver}>{formatSalesRep(record)}</RecordLine>
        </RecordBox>
        <RecordBox title={c.verification} icon="verification" testId="lead-record-verification">
          <RecordLine label={kind === "form" ? c.form : c.call}>{sourceCompanyText(record) || "—"}</RecordLine>
          {linked.map((fact) => (
            <RecordLine key={fact.key} label={fact.label}>
              <Link className="crm-link" href={fact.href} data-testid={`lead-record-link-${fact.key}`}>
                {fact.linkLabel} →
              </Link>
            </RecordLine>
          ))}
          <LeadSheetProof record={record} model={model} canVerify={isOwner} />
        </RecordBox>
      </div>
    </>
  );
}

function LeadTimeline({ jobNo }: { jobNo: string | null | undefined }) {
  const job = jobNo?.trim() ?? "";
  const query = useQuery({
    queryKey: queryKeys.jobNumberTimeline.page(job, {}),
    queryFn: () => fetchJobNumberTimeline({ job_no: job }),
    enabled: Boolean(job),
  });
  if (!job) return <p className="crm-subtitle">{LEAD_RECORD_COPY.noJob}</p>;
  return (
    <div className="rp-box rp-box--wide">
      <RecordTimeline
        result={query.data}
        searched
        loading={query.isLoading}
        error={query.isError ? (query.error instanceof Error ? query.error.message : "Unable to load the job timeline.") : undefined}
      />
    </div>
  );
}

export function LeadRecordPage({ kind, id }: { kind: LeadKind; id: string }) {
  const c = LEAD_RECORD_COPY;
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const role = useDashboardRole();
  const isOwner = role === "owner";
  const facets = useFacetOptions();
  const listSearch = listQuery(searchParams ?? new URLSearchParams());
  const state = useMemo(() => parseLeadsUrl(searchParams), [searchParams]);
  const pipeline = useLeadPipeline(state);
  const resource = kind === "form" ? "form-leads" : "call-leads";

  const detail = useQuery({
    queryKey: queryKeys.details.resource(resource, id),
    queryFn: () => fetchAdminDetail<AdminRecord>(resource, id),
  });
  const record = detail.data ?? null;
  const config = useMemo(() => withFacetOptions(operationalConfigs[resource], facets), [resource, facets]);
  const tabs = record ? leadRecordTabs(record, { canEdit: !config.readOnly }) : leadRecordTabs({}, { canEdit: false });
  const tab = parseLeadRecordTab(searchParams?.get("tab"), tabs);

  const keys = pipeline.visibleItems.map((item) => `${item.__kind}:${getRecordId(item)}`);
  const step = recordStep(keys, `${kind}:${id}`, { total: pipeline.exactTotal, canLoadMore: pipeline.hasMore });
  // "Next" asked from the last loaded record: step forward once the next page arrives (only from that record).
  const pendingFrom = useRef<string | null>(null);
  const go = (key: string) => {
    const [nextKind, nextId] = key.split(":") as [LeadKind, string];
    router.replace(leadPageHref(nextKind, nextId, listSearch, tab === "edit" ? null : tab));
  };
  useEffect(() => {
    if (pendingFrom.current === `${kind}:${id}` && step.nextId) {
      pendingFrom.current = null;
      go(step.nextId);
    }
    // `go` reads the current URL state; the effect only needs the arrival of the next record.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.nextId]);

  // Opened from the Outreach Desk numbers: Back returns there.
  const siReturn = salesIntelligenceReturnHref(searchParams);
  const back = () => {
    if (siReturn) {
      router.push(siReturn);
      return;
    }
    const listHref = `${LEADS_PATH}${listSearch}`;
    if (typeof window !== "undefined" && window.sessionStorage.getItem("vantage:record-origin") === listHref && window.history.length > 1) {
      router.back();
    } else {
      router.push(listHref);
    }
  };
  const setTab = (next: LeadRecordTabKey) => router.replace(leadPageHref(kind, id, listSearch, next === "overview" ? null : next));

  const status = record ? leadStatus(record) : null;
  const priority = record ? priorityLabel(record.granot_priority) : null;
  const received = record?.timestamp ? formatRelative(String(record.timestamp)) : null;

  return (
    <RecordPageFrame<LeadRecordTabKey>
      testId="lead-record-page"
      backLabel={siReturn ? "Back to the Outreach Desk" : c.back}
      onBack={back}
      step={step}
      onPrev={() => step.prevId && go(step.prevId)}
      onNext={() => {
        if (step.nextId) go(step.nextId);
        else if (step.nextNeedsLoad) {
          pendingFrom.current = `${kind}:${id}`;
          pipeline.fetchMore();
        }
      }}
      loadingNext={pipeline.fetchingMore}
      title={record ? leadName(record) : detail.isError ? c.notFound : <SkeletonLine width="40%" height={24} />}
      action={record && <LeadBookingAction record={record} kind={kind} />}
      badges={
        record ? (
          <>
            {priority ? <span className="crm-prio">{priority}</span> : null}
            {status ? <Pill variant={status.variant}>{status.label}</Pill> : null}
            {record.no_sync === true ? <Pill variant="gray">{c.hiddenFromSheets}</Pill> : null}
            {isDuplicate(record) ? <Pill variant="gray">{c.duplicate}</Pill> : null}
          </>
        ) : null
      }
      jobNo={record ? (stringValue(record.job_no) ?? null) : null}
      subline={received ? c.received(received, kind === "form" ? c.form : c.call) : null}
      tabs={tabs}
      activeTab={tab}
      onTab={setTab}
    >
      {detail.isError ? <ReadFailure what={c.notFound} error={detail.error} onRetry={() => void detail.refetch()} /> : null}
      {record && (tab === "overview" || tab === "messages" || tab === "source") ? (
        <LeadRecordSections
          key={id}
          record={record}
          kind={kind}
          tab={tab}
          isOwner={isOwner}
          granularityLabelByKey={facets.granularityLabelByKey}
          onTab={setTab}
          onSaved={() => void detail.refetch()}
        />
      ) : null}
      {record && isOwner && tab === "overview" ? <FormCallPairBox key={`pair-${id}`} kind={kind} id={id} /> : null}
      {record && tab === "timeline" ? <LeadTimeline jobNo={stringValue(record.job_no)} /> : null}
      {record && tab === "edit" ? (
        <div className="rp-box rp-box--wide">
          <EditForm
            config={config}
            record={record}
            resource={resource}
            uiResource={resource}
            onSaved={() => {
              void detail.refetch();
              void queryClient.invalidateQueries({ queryKey: queryKeys.lists.all });
            }}
          />
        </div>
      ) : null}
    </RecordPageFrame>
  );
}
