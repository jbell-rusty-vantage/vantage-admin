import type { EditFieldConfig } from "@/components/operational/operational-configs";
import { floridaCalendarDateInputValue, storedCalendarDateInputValue } from "@/lib/floridaTime";

/** The text an edit field starts with. `timestamp` is a moment in time; every other date is a stored calendar day. */
export function toEditInputValue(value: unknown, field: Pick<EditFieldConfig, "key" | "type">): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (field.type === "date") {
    return field.key === "timestamp"
      ? floridaCalendarDateInputValue(String(value))
      : storedCalendarDateInputValue(String(value));
  }
  return String(value);
}

/**
 * Only the fields the person changed. Resending an untouched field would rewrite data nobody edited: a lead's
 * creation time would lose its hour, and an automatic rep would become a manual one.
 */
export function buildUpdatePayload(
  formData: FormData,
  fields: readonly EditFieldConfig[],
  initialValue: (field: EditFieldConfig) => string,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of fields) {
    const raw = String(formData.get(field.key) ?? "").trim();
    if (!raw || raw === initialValue(field).trim()) {
      continue;
    }
    if (field.key === "receiver_agent") {
      payload.receiver_agent = raw;
      payload.receiver_agent_source = "manual";
      continue;
    }
    if (field.type === "number") {
      const number = Number(raw);
      if (Number.isFinite(number)) {
        payload[field.key] = number;
      }
    } else {
      payload[field.key] = raw;
    }
  }
  return payload;
}
