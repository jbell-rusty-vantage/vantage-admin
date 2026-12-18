import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient } from "@tanstack/react-query";
import { checkFields, clearFieldProof, FieldProof } from "../components/records/field-proof";
import { CancellationRow } from "../components/cancellations/cancellation-row";
import { CancellationCard } from "../components/cancellations/cancellation-card";
import type { FieldResult } from "../lib/api/admin";

test("linked checks share receipts, hide unknown writes on both densities and reject late results", async () => {
  const client = new QueryClient();
  const groups = new Map([["CancelledLead" as const, ["cancel"]]]);
  const checked_at = "2026-05-12T14:00:00Z";
  const item: FieldResult = {
    id: "cancel",
    entity_model: "CancelledLead",
    outcome: "Verified",
    targets: [
      {
        model: "CancelledLead",
        id: "cancel",
        workbook: "Master Booked",
        tab: "Cancelled Deals",
        rows: [4],
        fields: [],
        status: "Verified",
      },
      {
        model: "BookedLead",
        id: "booking",
        workbook: "Master Booked",
        tab: "Booked Deals",
        rows: [23],
        fields: [],
        status: "Verified",
      },
      { model: "FormLead", id: "lead", workbook: "Master Leads", tab: "Forms", rows: [221], fields: [], status: "Verified" },
    ],
  };
  const read = async () => ({ items: [item], checked_at });
  const result = await checkFields(client, groups, read);
  const verdict = result.items[0];
  assert.equal(client.getQueryData<Map<string, unknown>>(["live-sheet-fields"])?.size, 3);
  const html = renderToStaticMarkup(createElement(FieldProof, { live: verdict.live! }));
  for (const row of [221, 23, 4]) assert.match(html, new RegExp("Row " + row));
  const props = { item: { _id: "cancel", sheet_sync: [] }, verdict, onOpenFallback: () => {}, onOpenBooking: () => {} };
  for (const el of [createElement(CancellationCard, props), createElement(CancellationRow, props)]) {
    const row = renderToStaticMarkup(el);
    assert.match(row, /Cancelled Deals · Row 4 · Verified/);
    assert.doesNotMatch(row, /No saved write|No sheet status|Not checked/);
  }
  const late = checkFields(client, groups, read);
  clearFieldProof(client);
  await assert.rejects(late, /superseded/);
  assert.equal(client.getQueryData<Map<string, unknown>>(["live-sheet-fields"])?.size, 0);
});
