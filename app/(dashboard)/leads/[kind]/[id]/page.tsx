import { Suspense } from "react";
import { notFound } from "next/navigation";
import { LeadRecordPage } from "@/components/leads/lead-record-page";

/** A lead's full page (Owner, December 17): `/leads/form/<id>` or `/leads/call/<id>`, with the list's query. */
export default async function LeadRecordRoute({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (kind !== "form" && kind !== "call") notFound();
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the lead…</p>}>
      <LeadRecordPage kind={kind} id={decodeURIComponent(id)} />
    </Suspense>
  );
}
