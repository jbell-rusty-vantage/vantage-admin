"use client";

import { useState, type ComponentProps } from "react";
import { ArrowUpDown, BookOpenCheck, CircleX, Hash, Inbox, History } from "lucide-react";
import { formatDateTime } from "@/components/data-table/formatters";
import { JobTimelineDashboardView } from "@/components/job-number-timeline/job-timeline-dashboard";
import { EvidenceDetails } from "@/components/job-number-timeline/evidence-details";
import { AttentionPanel } from "@/components/job-number-timeline/attention-panel";
import { isEnhancedJobTimelineEvent, isEnhancedJobTimelinePage, type JobTimelineEventKind } from "@/lib/api/jobNumberTimeline";

const icons: Partial<Record<JobTimelineEventKind, typeof History>> = {
  lead_created: Inbox,
  source_received: Inbox,
  job_number_acquired: Hash,
  official_booking: BookOpenCheck,
  official_cancellation: CircleX,
};

/** Keep the server's event order and conclusions. The full proof and stage views stay available. */
export function RecordTimeline(props: ComponentProps<typeof JobTimelineDashboardView>) {
  const [newest, setNewest] = useState(true);
  const { result } = props;
  if (props.loading || props.error || result?.status !== "ok") {
    return <JobTimelineDashboardView {...props} />;
  }
  const { page } = result;
  const events = newest ? [...page.events].reverse() : page.events;
  const enhanced = [...page.events].filter(isEnhancedJobTimelineEvent);
  return (
    <>
      <div className="rp-top">
        <h2>Job timeline</h2>
        {events.length > 1 && (
          <button type="button" className="crm-button crm-button--quiet crm-button--sm" onClick={() => setNewest(!newest)}>
            <ArrowUpDown size={15} aria-hidden="true" /> {newest ? "Newest first" : "Oldest first"}
          </button>
        )}
      </div>
      {isEnhancedJobTimelinePage(page) && page.attention.length > 0 && <AttentionPanel items={page.attention} />}
      {!events.length && <p className="crm-subtitle">No milestones recorded yet.</p>}
      <ol className="rp-events">
        {events.map(event => {
          const Icon = icons[event.kind] ?? History;
          return (
            <li key={event.id}>
              <span><Icon size={17} aria-hidden="true" /></span>
              <div>
                <time dateTime={event.event_at}>{formatDateTime(event.event_at)} ET</time>
                <h3>{event.headline}</h3>
                {isEnhancedJobTimelineEvent(event) && (
                  <>
                    {event.summary && event.summary !== event.headline && <p>{event.summary}</p>}
                    <EvidenceDetails event={event} events={enhanced} />
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <details className="rp-ids">
        <summary>Full timeline and supporting evidence</summary>
        <JobTimelineDashboardView {...props} />
      </details>
    </>
  );
}
