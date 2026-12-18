"use client";

import { useState } from "react";
import { connectBookingToLead, type ConnectBookingToLeadBody } from "@/lib/api/granotLifecycle";
import { createAttemptKeys } from "./book-lead-model";

/** Keep the same key after a lost response, scoped to this booking and exact selection. */
export function useConnectBooking() {
  const [attempt] = useState(() => createAttemptKeys());
  return (bookingId: string, body: ConnectBookingToLeadBody) =>
    connectBookingToLead(bookingId, body, attempt.keyFor(JSON.stringify([bookingId, body])));
}
