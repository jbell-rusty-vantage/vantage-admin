/** How a lead the server linked or suggested reads to the Owner. Pure, shared by the booking form and the booking page. */
import { formatPhone, formatShortDate } from "@/components/ui/crm/format";
import type { BookingLeadSummary } from "@/lib/api/bookingLeads";

export const LEAD_SUGGESTION_COPY = {
  heading: (count: number) => (count > 1 ? "Possible leads" : "Possible lead"),
  link: "Link this lead",
  linking: "Linking…",
  unnamed: "Unnamed lead",
  job: (jobNo: string) => `Job ${jobNo}`,
  received: (date: string) => `Received ${date}`,
  matched: { lead_id: "Same lead ID", job_number: "Same job number", phone: "Same phone number" },
  failed: "This lead could not be linked.",
} as const;

export function suggestedLeadName(lead: BookingLeadSummary): string {
  return lead.name ?? LEAD_SUGGESTION_COPY.unnamed;
}

/** "(555) 010-0001 · 10best Inbounds · Received Dec 28 · Job P5569587", leaving out what the lead does not have. */
export function leadSummaryFacts(lead: BookingLeadSummary, now?: Date): string {
  return [
    formatPhone(lead.phone_number),
    lead.source,
    lead.received_at ? LEAD_SUGGESTION_COPY.received(formatShortDate(lead.received_at, now)) : null,
    lead.job_no ? LEAD_SUGGESTION_COPY.job(lead.job_no) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function suggestionReason(lead: BookingLeadSummary): string {
  return lead.matched_by.map((match) => LEAD_SUGGESTION_COPY.matched[match]).join(" · ");
}
