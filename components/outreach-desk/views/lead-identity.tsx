import type { ReactNode } from "react";
import type { SalesOutreachDetailDto, SalesOutreachQueueRowDto } from "@/lib/api/salesOutreach";
import { jobLabel } from "../lib/format";
import { deskCopy } from "../outreach-desk-copy";
import { CopyButton } from "../primitives";

/** Use only the facts returned on this surface. Queue rows don't carry the detail's uncertainty flag. */
export function LeadIdentity({ row, detail, children }:
  | { row: SalesOutreachQueueRowDto; detail?: never; children?: ReactNode }
  | { detail: SalesOutreachDetailDto; row?: never; children?: never }
) {
  const subject = row ?? detail.subject;
  const inCadence = row ? row.subject_status !== "review" : detail.subject.lead_model === "FormLead";
  const raw = row ? row.priority_raw : detail.priority.raw;
  const uncertain = detail?.priority.uncertain;
  const job = subject.job_pending || !subject.job_no?.trim() ? null : subject.job_no;
  const phone = subject.phone && /\d/.test(subject.phone) ? subject.phone : null;
  const Name = row ? "strong" : "h2";

  return <div className={row ? "od-lead-cell" : "od-contact"}>
    <div className="od-lead-identity">
      {subject.name && <Name className={row ? undefined : "od-lead__name"}>{subject.name}</Name>}
      <span className="od-priority" data-uncertain={uncertain || undefined}>
        {raw?.trim() ? deskCopy.workflows.code(raw) : deskCopy.lead.priorityUnknown}
        {uncertain && ` · ${deskCopy.lead.unconfirmed}`}
      </span>
    </div>
    <div className="od-contact-line">
      <span className={row ? "od-job" : "od-lead__job"}>{jobLabel(job, inCadence)}</span>
      <CopyButton key={job} kind="job" value={job} />
    </div>
    {phone && <div className="od-contact-line">
      <span className={row ? "od-row-phone" : "od-lead__phone"}>{phone}</span>
      <CopyButton key={phone} kind="phone" value={phone} />
    </div>}
    {children}
  </div>;
}
