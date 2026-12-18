import { useQuery } from "@tanstack/react-query";
import { fetchAdminDetail, fetchAdminList, getRecordId, type AdminRecord } from "@/lib/api/admin";
import { granotContactWarning } from "@/lib/granot-contact";
import { leadJobNo, normalizedJob } from "@/components/bookings/book-lead-model";
import { canBook } from "@/components/leads/lead-card-model";
import { originalLeadContact, readGranotContactSnapshot } from "@/components/operational/form-lead-contacts";
import { Button } from "@/components/ui/button";

type Contact = { name: string; phone: string };

export function bookingContacts(record: AdminRecord, isCall: boolean) {
  const entries: Array<Contact & { label: string; email: string }> = [];
  function add(label: string, value: unknown) {
    if (!value || typeof value !== "object") return;
    const card = value as AdminRecord;
    const name = String(card.name || [card.first_name, card.last_name].filter(Boolean).join(" ")).trim();
    const phone = String(card.phone_number || "").trim();
    const email = String(card.email || "").trim();
    if (!name && !phone && !email) return;
    if (entries.some(e => e.name === name && e.phone === phone && e.email === email)) return;
    entries.push({ label, name, phone, email });
  }
  add("Current Granot contact", record.granot_contact_snapshot);
  add(isCall ? "Original call" : "Form submitted", originalLeadContact(record, isCall));
  if (isCall && Array.isArray(record.granot_contact_history)) {
    for (const card of [...record.granot_contact_history].reverse()) add("Previous Granot contact", card);
  }
  return entries;
}

export function BookingContactOptions({ isCall, selected, source, lookup, onChoose }: {
  isCall: boolean;
  selected: AdminRecord | null;
  source: string;
  lookup: string;
  onChoose: (contact: Contact) => void;
}) {
  const id = selected ? getRecordId(selected) : "";
  const key = lookup.trim();
  const query = useQuery({
    queryKey: ["booking-contact", isCall, id, key, source],
    enabled: Boolean(id || (isCall ? normalizedJob(key) : /^[a-f0-9]{24}$/i.test(key))),
    retry: false,
    queryFn: async ({ signal }) => {
      let target = id || key;
      if (!id && isCall) {
        await new Promise(resolve => setTimeout(resolve, 300));
        signal.throwIfAborted();
        const result = await fetchAdminList<AdminRecord>("call-leads", { job_no: key, limit: 25 });
        const exact = result.items.filter(item => normalizedJob(leadJobNo(item)) === normalizedJob(key));
        if (result.has_next_page || exact.length !== 1) return null;
        target = getRecordId(exact[0]);
      }
      const lead = await fetchAdminDetail<AdminRecord>(isCall ? "call-leads" : "form-leads", target);
      if (!canBook(lead) || (isCall && source && source !== lead.source_company)) return null;
      if (isCall && key && normalizedJob(leadJobNo(lead)) !== normalizedJob(key)) return null;
      return lead;
    },
  });
  if (query.isLoading) return <p role="status">Checking lead contact…</p>;
  if (query.isError || query.data === null) return <p role="status">Could not verify a single available lead. Check the source and job or use Find a lead.</p>;
  if (!query.data) return null;
  const warning = granotContactWarning(readGranotContactSnapshot(query.data), isCall);
  return (
    <div className="mt-3 space-y-2">
      {warning && <p className="text-sm font-medium text-amber-800">{warning} · Check the booking contact</p>}
      {bookingContacts(query.data, isCall).map(({ label, name, phone, email }, index) => (
        <div key={index} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm">
          <div><strong>{label}</strong><p>{[name, phone, email].filter(Boolean).join(" · ")}</p></div>
          {(name || phone) && <Button type="button" variant="outline" onClick={() => onChoose({ name, phone })}>Use for booking</Button>}
        </div>
      ))}
    </div>
  );
}
