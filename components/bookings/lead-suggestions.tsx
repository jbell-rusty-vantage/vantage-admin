"use client";
/**
 * Leads the server thinks may belong to a booking that has none. An offer only: nothing is preselected, nothing is
 * asked when it is ignored, and it renders nothing when there is no suggestion.
 */
import { useId } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchAdminDetail, type AdminRecord } from "@/lib/api/admin";
import type { BookingLeadSummary } from "@/lib/api/bookingLeads";
import type { ConnectBookingToLeadResult } from "@/lib/api/granotLifecycle";
import { invalidateGranotLifecycleCommandViews } from "@/lib/query/granotLifecycle";
import { LEAD_SUGGESTION_COPY as COPY, leadSummaryFacts, suggestedLeadName, suggestionReason } from "./lead-suggestion-model";
import { useConnectBooking } from "./use-connect-booking";

export function LeadSuggestions({
  suggestions,
  bookingId,
  jobNo,
  canLink,
  onLinked,
}: {
  suggestions: readonly BookingLeadSummary[];
  bookingId: string;
  jobNo?: string;
  /** Only the Owner may link; anyone else sees the suggestion without the button. */
  canLink: boolean;
  onLinked?: (lead: BookingLeadSummary, result: ConnectBookingToLeadResult) => void;
}) {
  const headingId = useId();
  const queryClient = useQueryClient();
  const connectBooking = useConnectBooking();
  const link = useMutation({
    mutationFn: async (lead: BookingLeadSummary) => {
      // Read now, so a booking edited since it was shown still links; the server checks both records again.
      const booking = await fetchAdminDetail<AdminRecord>("booked-leads", bookingId);
      return connectBooking(bookingId, {
        expected_booking_revision: Number(booking.domain_revision ?? 0),
        selected_lead: { lead_model: lead.lead_model, lead_id: lead.lead_id },
      });
    },
    async onSuccess(result, lead) {
      onLinked?.(lead, result);
      await invalidateGranotLifecycleCommandViews(queryClient, { bookingId, jobNo, lead: result.lead_ref });
    },
  });
  if (suggestions.length === 0) return null;
  return (
    <section className="bf-suggestions" aria-labelledby={headingId} data-testid="lead-suggestions">
      <h3 id={headingId}>{COPY.heading(suggestions.length)}</h3>
      <ul className="bf-panel__list">
        {suggestions.map((lead) => {
          const linking = link.isPending && link.variables?.lead_id === lead.lead_id;
          const name = suggestedLeadName(lead);
          return (
            <li key={`${lead.lead_model}:${lead.lead_id}`} className="bf-option">
              <div className="bf-option__main">
                <strong>{name}</strong>
                <span className="bf-option__facts">{leadSummaryFacts(lead)}</span>
                <span className="bf-option__facts">{suggestionReason(lead)}</span>
              </div>
              {canLink ? (
                <button
                  type="button"
                  className="crm-button crm-button--quiet crm-button--sm"
                  aria-label={`${COPY.link}: ${name}`}
                  disabled={link.isPending}
                  onClick={() => link.mutate(lead)}
                >
                  {linking ? COPY.linking : COPY.link}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {link.isError ? (
        <p role="alert" className="bf-field__hint">
          {COPY.failed} {link.error instanceof Error ? link.error.message : ""}
        </p>
      ) : null}
    </section>
  );
}
