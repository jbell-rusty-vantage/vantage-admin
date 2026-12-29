import assert from "node:assert/strict";
import test from "node:test";
import { buildUpdatePayload, toEditInputValue } from "../components/operational/edit-form-values";
import { operationalConfigs, type EditFieldConfig } from "../components/operational/operational-configs";
import { resolveEditFieldValue } from "../components/operational/operational-detail-panel";

const field = (key: string, type: EditFieldConfig["type"]): EditFieldConfig => ({ key, label: key, type });

test("a stored calendar day opens on its own day; a creation time opens on its New York day", () => {
  for (const [key, stored, shown] of [
    ["book_date", "2026-12-26T00:00:00.000Z", "2026-12-26"],
    ["cancel_date", "2027-01-01T00:00:00.000Z", "2027-01-01"],
    ["move_date", "2026-12-28T05:00:00.000Z", "2026-12-28"],
    ["timestamp", "2026-12-22T02:30:00.000Z", "2026-12-21"],
    ["book_date", "not a date", ""],
  ] as const) assert.equal(toEditInputValue(stored, field(key, "date")), shown, `${key} ${stored}`);
});

test("a save sends only what the person changed", () => {
  const fields = [field("timestamp", "date"), field("book_date", "date"), field("deposit_amount", "number"), field("source", "select"), field("receiver_agent", "select")];
  const record: Record<string, unknown> = { timestamp: "2026-12-22T02:30:00.000Z", book_date: "2026-12-26T00:00:00.000Z", deposit_amount: 4029.55, source: "Main Site Forms", receiver_agent: "agent-1" };
  const initial = (f: EditFieldConfig) => toEditInputValue(record[f.key], f);
  const save = (changes: Record<string, string>) => {
    const form = new FormData();
    for (const f of fields) form.set(f.key, changes[f.key] ?? initial(f));
    return buildUpdatePayload(form, fields, initial);
  };
  assert.deepEqual(save({}), {});
  assert.deepEqual(save({ source: "10best Inbounds" }), { source: "10best Inbounds" });
  assert.deepEqual(save({ book_date: "2026-12-27", deposit_amount: "4100" }), { book_date: "2026-12-27", deposit_amount: 4100 });
  assert.deepEqual(save({ receiver_agent: "agent-2" }), { receiver_agent: "agent-2", receiver_agent_source: "manual" });
});

test("a booking's customer name can be added or corrected, and is never cleared", () => {
  const fields = operationalConfigs.bookings.editFields;
  for (const [name, record, typed, sent] of [
    ["added", { job_no: "P1" }, "Maria Example", { customer_name: "Maria Example" }],
    ["corrected", { customer: { full_name: "Maria Exmple" } }, "Maria Example", { customer_name: "Maria Example" }],
    ["unchanged", { customer_name: "Maria Example" }, "Maria Example", {}],
    ["blanked", { customer_name: "Maria Example" }, "", {}],
  ] as const) {
    const initial = (f: EditFieldConfig) => resolveEditFieldValue(record, f);
    const form = new FormData();
    for (const f of fields) form.set(f.key, f.key === "customer_name" ? typed : initial(f));
    assert.deepEqual(buildUpdatePayload(form, fields, initial), sent, name);
  }
});
