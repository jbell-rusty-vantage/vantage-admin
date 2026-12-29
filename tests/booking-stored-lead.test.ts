import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BOOKINGS_CONNECT_COPY } from "../components/bookings/bookings-copy";
import {
  canConnectBookingToLead,
  storedLeadChip,
} from "../components/bookings/booking-stored-lead";
import { StoredLeadChip } from "../components/bookings/booking-stored-lead-section";
import type { AdminRecord } from "../lib/api/admin";

const forbidden = [
  "ingested_contact_snapshot",
  "granot_contact_snapshot",
  "differs_from_ingested",
  "is_leadless_booking",
  "lead_ref",
  "synced to the sheet",
  "already updated",
];

test("Bookings Connect copy uses owner words and never claims the sheet already updated", () => {
  const blob = JSON.stringify(BOOKINGS_CONNECT_COPY);
  for (const word of forbidden) {
    assert.equal(blob.includes(word), false, word);
  }
  assert.match(BOOKINGS_CONNECT_COPY.success, /Master Leads/);
  assert.match(BOOKINGS_CONNECT_COPY.success, /Master Booked/);
  assert.doesNotMatch(BOOKINGS_CONNECT_COPY.success, /synced|already/i);
});

test("any active, non-referral booking without a lead can be connected, whichever form filed it", () => {
  const noLead = { label: "No stored lead", tone: "warning" } as const;
  const cases: Array<[string, AdminRecord, boolean, ReturnType<typeof storedLeadChip>]> = [
    ["leadless", { is_leadless_booking: true }, true, noLead],
    ["filed by the Owner", { is_leadless_booking: true, booking_origin: "owner_booking" }, true, noLead],
    ["filed by an employee", { is_leadless_booking: true, booking_origin: "employee_booking" }, true, noLead],
    ["with an open lead case", { is_leadless_booking: true, has_open_booking_lead_reconciliation_case: true, has_pending_reconciliation_case: true }, true, noLead],
    ["cancelled", { is_leadless_booking: true, cancelled: "2026-08-01" }, false, noLead],
    ["referral", { is_referral_booking: true }, false, { label: "Referral", tone: "muted" }],
    ["with a lead", { lead_ref: "a".repeat(24), lead_model: "FormLead" }, false, null],
  ];
  for (const [name, record, connectable, chip] of cases) {
    assert.equal(canConnectBookingToLead(record), connectable, name);
    assert.deepEqual(storedLeadChip(record), chip, name);
  }
});

test("Stored lead table chip renders owner labels without Lead IDs", () => {
  const leadless = renderToStaticMarkup(createElement(StoredLeadChip, {
    record: { is_leadless_booking: true },
  }));
  assert.match(leadless, /No stored lead/);
  assert.doesNotMatch(leadless, /is_leadless_booking|lead_ref|[a-f0-9]{24}/);

  const referral = renderToStaticMarkup(createElement(StoredLeadChip, {
    record: { is_referral_booking: true },
  }));
  assert.match(referral, /Referral/);
  assert.doesNotMatch(referral, /Connect/);
});

test("Connect search and attached cards reuse the intake cycle helper for Form and Call", () => {
  const panel = readFileSync(
    path.join(process.cwd(), "components/bookings/connect-lead-panel.tsx"),
    "utf8",
  );
  const section = readFileSync(
    path.join(process.cwd(), "components/bookings/booking-stored-lead-section.tsx"),
    "utf8",
  );
  assert.match(panel, /IntakeContactCycleLine/);
  assert.match(panel, /onConnected/);
  assert.match(section, /model === "CallLead"/);
  assert.match(section, /!attached/);
  assert.match(section, /readOnly/);
});

test("Bookings detail panel mounts Stored lead after Summary and keeps reconciliation out of the file", () => {
  const panel = readFileSync(
    path.join(process.cwd(), "components/operational/operational-detail-panel.tsx"),
    "utf8",
  );
  assert.match(panel, /stored_lead/);
  assert.match(panel, /BookingStoredLeadSection/);
  assert.match(panel, /readOnly=\{readOnly\}/);
  assert.doesNotMatch(panel, /bookingLeadReconciliation/);
  const bookingsPage = readFileSync(
    path.join(process.cwd(), "app/(dashboard)/bookings/reconciliation/page.tsx"),
    "utf8",
  );
  assert.doesNotMatch(bookingsPage, /Connect a lead|connect-lead|BookingStoredLeadSection/);
});
