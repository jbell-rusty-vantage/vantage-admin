"use client";
/**
 * The full-page record frame (Linked Leads and Bookings mockup; Owner, December 17): ← Back to the list, ← n / N →
 * through the list it came from, the name with its pills, a copyable Job #, the received line, then the tabs.
 * Presentational; the lead and booking pages own the data. Styles in app/styles/record-page.css.
 */
import { icons } from "@/components/ui/crm/icons";
import type { ReactNode } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Contact, ShieldCheck, Users, Sheet, Fingerprint, Pencil } from "lucide-react";
import { CopyJobButton, cx } from "@/components/ui/crm/primitives";
import { recordStepLabel, type RecordStep } from "./record-nav";

const sectionIcons: Record<string, typeof icons.today> = {
  overview: icons.today, messages: icons.texts, timeline: icons.timeline, source: icons.source, edit: Pencil,
};

export type RecordTab<K extends string> = { key: K; label: string };

export function RecordPageFrame<K extends string>({
  backLabel,
  onBack,
  step,
  onPrev,
  onNext,
  loadingNext = false,
  title,
  badges,
  action,
  jobNo,
  subline,
  tabs,
  activeTab,
  onTab,
  children,
  testId,
}: {
  backLabel: string;
  onBack: () => void;
  step: RecordStep | null;
  onPrev: () => void;
  onNext: () => void;
  loadingNext?: boolean;
  title: ReactNode;
  badges?: ReactNode;
  action?: ReactNode;
  jobNo?: string | null;
  subline?: ReactNode;
  tabs: readonly RecordTab<K>[];
  activeTab: K;
  onTab: (tab: K) => void;
  children: ReactNode;
  testId?: string;
}) {
  const label = step ? recordStepLabel(step) : "";
  return (
    <div className="crm-page rp" style={{ padding: 0 }} data-testid={testId}>
      <header className="rp-header">
        <div className="rp-top">
          <button type="button" className="crm-button crm-button--quiet crm-button--sm rp-back" onClick={onBack} data-testid="record-back">
            <ArrowLeft aria-hidden="true" width={16} height={16} />
            {backLabel}
          </button>
          {label ? (
            <div className="rp-step" role="group" aria-label="Records in this list" data-testid="record-step">
              <button
                type="button"
                className="crm-button crm-button--quiet crm-button--sm"
                aria-label="Previous record"
                disabled={!step?.prevId}
                onClick={onPrev}
                data-testid="record-prev"
              >
                <ChevronLeft aria-hidden="true" width={16} height={16} />
              </button>
              <span className="rp-step__label" aria-live="polite">
                {label}
              </span>
              <button
                type="button"
                className="crm-button crm-button--quiet crm-button--sm"
                aria-label="Next record"
                disabled={!step?.nextId && !step?.nextNeedsLoad}
                aria-busy={loadingNext || undefined}
                onClick={onNext}
                data-testid="record-next"
              >
                <ChevronRight aria-hidden="true" width={16} height={16} />
              </button>
            </div>
          ) : null}
        </div>
        <div className="rp-head">
          <h1 className="rp-title">{title}</h1>
          {badges ? <div className="rp-badges">{badges}</div> : null}
          {action && <div className="rp-primary">{action}</div>}
        </div>
        <div className="rp-sub">
          {jobNo ? (
            <span className="rp-job">
              Job #{jobNo} <CopyJobButton jobNo={jobNo} />
            </span>
          ) : null}
          {subline ? <small>{subline}</small> : null}
        </div>
        <div className="rp-tabs" role="tablist" aria-label="Record sections">
          {tabs.map((tab) => {
            const Icon = sectionIcons[tab.key];
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={tab.key === activeTab}
                className={cx("rp-tab", tab.key === activeTab && "rp-tab--current")}
                onClick={() => onTab(tab.key)}
                data-testid={`record-tab-${tab.key}`}
              >
                {Icon && <Icon size={16} aria-hidden="true" />}{tab.label}
              </button>
            );
          })}
        </div>
      </header>
      <div role="tabpanel" className="rp-body" data-tab={activeTab}>
        {children}
      </div>
    </div>
  );
}

const boxIcons = {
  contact: Contact, move: icons.move, outreach: icons["outreach-desk"], verification: ShieldCheck,
  booking: icons.bookings, sales: Users, cancellation: icons.cancels, lead: icons.leads,
  sheet: Sheet, ids: Fingerprint, sms: icons.texts, source: icons.source,
};

/** One titled box of label/value lines (the mockup's `box`). */
export function RecordBox({ title, icon, children, testId, wide = false }: { title: string; icon?: keyof typeof boxIcons; children: ReactNode; testId?: string; wide?: boolean }) {
  const Icon = icon ? boxIcons[icon] : null;
  return (
    <section className={cx("rp-box", wide && "rp-box--wide")} aria-label={title} data-testid={testId}>
      <h2>{Icon && <Icon size={18} aria-hidden="true" />}{title}</h2>
      {children}
    </section>
  );
}

export function RecordLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rp-line">
      <span>{label}</span>
      <span>{children}</span>
    </div>
  );
}
