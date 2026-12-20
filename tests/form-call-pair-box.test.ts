import assert from "node:assert/strict";
import test from "node:test";
import { pairBookingState } from "../components/leads/form-call-pair-box";
import type { LeadFormCallPair } from "../lib/api/granotLifecycle";

// Form–Call pair on both lead records (Owner 2026-12-19): which lead holds the one booking.
test("pairBookingState names where the pair's single booking sits", () => {
  const base: LeadFormCallPair = {
    form_lead_id: "f", call_lead_id: "c", form_job_no: "1", call_job_no: "2", jobs_differ: true,
    form_booking_id: null, call_booking_id: null, call_booking_revision: null, call_booked_via: null,
  };
  const cases: Array<[Partial<LeadFormCallPair>, string, string | null]> = [
    [{}, "Not booked", null],
    [{ call_booking_id: "b", call_booking_revision: 0 }, "On the Call", "b"],
    [{ form_booking_id: "b" }, "On the original Form", "b"],
    [{ form_booking_id: "b", call_booked_via: "b" }, "Booked through the original Form", "b"],
  ];
  for (const [patch, label, bookingId] of cases) assert.deepEqual(pairBookingState({ ...base, ...patch }), { label, bookingId });
});
