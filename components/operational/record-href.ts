/**
 * Deep links to the official records. A lead or a booking opens its own full page (Owner, December 17):
 * `/leads/<form|call>/<id>` and `/bookings/<id>`, carrying the list's query so Back and ← n / N → follow the list it
 * came from. A cancellation still opens in the Cancellations workspace (`?record=<id>`). The old drawer links
 * (`/leads?lead=&lk=`, `/bookings?record=`) redirect to the pages.
 */

export type OfficialRecordType = "form_lead" | "call_lead" | "booked_lead" | "cancelled_lead";

export const LEADS_PATH = "/leads";
export const BOOKINGS_PATH = "/bookings";
export const CANCELLATIONS_PATH = "/bookings/cancellations";

/** A lead's full page; `listSearch` is the list query it was opened from (`?…`), `tab` a page tab. */
export function leadPageHref(kind: "form" | "call", id: string, listSearch = "", tab?: string | null): string {
  const params = new URLSearchParams(listSearch.startsWith("?") ? listSearch.slice(1) : listSearch);
  if (tab) params.set("tab", tab);
  const query = params.toString();
  return `${LEADS_PATH}/${kind}/${encodeURIComponent(id)}${query ? `?${query}` : ""}`;
}

/** A booking's full page, the same way. */
export function bookingPageHref(id: string, listSearch = "", tab?: string | null): string {
  const params = new URLSearchParams(listSearch.startsWith("?") ? listSearch.slice(1) : listSearch);
  if (tab) params.set("tab", tab);
  const query = params.toString();
  return `${BOOKINGS_PATH}/${encodeURIComponent(id)}${query ? `?${query}` : ""}`;
}

export function leadHref(kind: "form" | "call", id: string, options: { duplicate?: boolean; panel?: string } = {}): string {
  return leadPageHref(kind, id, options.duplicate ? "?show=duplicates" : "", options.panel === "message" ? "messages" : null);
}

export function recordHref(
  recordType: OfficialRecordType | null | undefined,
  recordId: string | null | undefined,
): string | null {
  if (!recordType || !recordId) {
    return null;
  }
  switch (recordType) {
    case "form_lead":
      return leadHref("form", recordId);
    case "call_lead":
      return leadHref("call", recordId);
    case "booked_lead":
      return bookingPageHref(recordId);
    case "cancelled_lead":
      return `${CANCELLATIONS_PATH}?record=${encodeURIComponent(recordId)}`;
  }
}
