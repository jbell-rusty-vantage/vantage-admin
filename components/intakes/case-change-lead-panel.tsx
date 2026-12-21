"use client";
/**
 * Change Lead for a booking to finish: the Book lead side panel's chrome (`.bf-panel`: a side panel on desktop,
 * full screen below 768 px) around the case lead picker, which keeps its own data source (the case candidates) and
 * scope chips. Cancel, Escape or the scrim return to the unchanged draft.
 */
import { useEffect } from "react";
import { X } from "lucide-react";
import { candidateLeadName } from "@/components/granot-lifecycle/candidate-lead-facts";
import { LeadPicker, type LeadChoice } from "@/components/records/lead-picker";
import { formatPhone } from "@/components/ui/crm/format";
import type { GranotLifecycleCandidateItem } from "@/lib/api/granotLifecycle";

export const CASE_CHANGE_LEAD_COPY = {
  title: "Change Lead",
  hint: "Search by name, phone, email, job number, LID or form reference. Verify the customer before choosing.",
  current: "Current lead",
  none: "No lead chosen",
  cancel: "Cancel",
} as const;

export function CaseChangeLeadPanel({
  caseId,
  jobNo,
  current,
  onChoose,
  onCancel,
}: {
  caseId: string;
  jobNo: string;
  current: GranotLifecycleCandidateItem | undefined;
  onChoose: (choice: LeadChoice) => void;
  onCancel: () => void;
}) {
  const copy = CASE_CHANGE_LEAD_COPY;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className="bf-panel" role="dialog" aria-modal="true" aria-labelledby="case-change-lead-title" data-testid="case-change-lead-panel">
      <button type="button" className="bf-panel__scrim" aria-label={copy.cancel} onClick={onCancel} tabIndex={-1} />
      <section className="bf-panel__sheet">
        <header className="bf-panel__head">
          <div>
            <h2 id="case-change-lead-title">{copy.title}</h2>
            <p>{copy.hint}</p>
          </div>
          <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={onCancel} aria-label={copy.cancel}>
            <X aria-hidden="true" width={16} height={16} />
          </button>
        </header>
        <div className="bf-panel__current">
          <span className="bf-field__label">{copy.current}</span>
          {current ? (
            <div className="bf-option" data-chosen="true">
              <div className="bf-option__main">
                <strong>{candidateLeadName(current)}</strong>
                <span className="bf-option__facts">
                  {[current.lead_ref.model === "CallLead" ? "Call" : "Form", formatPhone(current.contact?.phone_number), current.job_no ? `Job #${current.job_no}` : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
            </div>
          ) : (
            <small>{copy.none}</small>
          )}
        </div>
        <LeadPicker caseId={caseId} jobNo={jobNo} chosenId={current?.lead_ref.id} onChoose={onChoose} />
        <div className="bf-actions">
          <button type="button" className="crm-button crm-button--quiet" onClick={onCancel}>
            {copy.cancel}
          </button>
        </div>
      </section>
    </div>
  );
}
