import { Suspense } from "react";
import { BookingRecordPage } from "@/components/bookings/booking-record-page";

/** A booking's full page (Owner, December 17): `/bookings/<id>`, with the list's query. */
export default async function BookingRecordRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the booking…</p>}>
      <BookingRecordPage id={decodeURIComponent(id)} />
    </Suspense>
  );
}
