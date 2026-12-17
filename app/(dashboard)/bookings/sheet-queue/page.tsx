import { Suspense } from "react";
import { SheetQueuePage } from "@/components/sheet-queue/sheet-queue-page";

/** Bookings → Sheet queue: the read-only sheet-sync outbox (Owner and Admin). */
export default function SheetQueueRoute() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the sheet queue…</p>}>
      <SheetQueuePage />
    </Suspense>
  );
}
