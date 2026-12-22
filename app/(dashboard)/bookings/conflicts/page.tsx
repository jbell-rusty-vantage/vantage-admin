import { Suspense } from "react";
import { ConflictsPage } from "@/components/bookings/conflicts/conflicts-page";

/** Bookings → Conflicts. Owner only: `canAccessDashboardPath` turns every other role away. */
export default function BookingConflictsRoute() {
  return (
    <Suspense fallback={<p className="crm-subtitle">Loading conflicts…</p>}>
      <ConflictsPage />
    </Suspense>
  );
}
