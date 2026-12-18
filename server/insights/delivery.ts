import type { AdminUserRecord } from "../users/types";
import { renderReport, type Report } from "./report";

export type Recipient = Pick<AdminUserRecord, "id" | "email" | "role" | "active">;
export function eligibleRecipient(user: Recipient | null): user is Recipient {
  return !!user && user.active && (user.role === "owner" || user.role === "manager");
}

// A stable key across timeouts and simultaneous requests. Retire sending before provider deduplication expires.
export async function sendReport(
  report: Report,
  user: Recipient | null,
  send: typeof fetch,
  config: { key?: string; from?: string },
  now = Date.now(),
) {
  if (!eligibleRecipient(user)) return 403;
  if (!config.key || !config.from) return 503;
  const age = now - Date.parse(report.observed);
  if (!Number.isFinite(age) || age < 0 || age >= 23 * 3600000) return 410;
  const pdf = await renderReport(report);
  const response = await send("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + config.key,
      "Idempotency-Key": "insights/" + report.report_id + "/" + user.id,
    },
    body: JSON.stringify({
      from: config.from,
      to: [user.email],
      subject: "Vantage performance report · " + report.current.range.start,
      text: "Attached is the two-page performance report for the selected period. The cutoff appears on both pages.",
      attachments: [{ filename: "vantage-performance.pdf", content: Buffer.from(pdf).toString("base64") }],
    }),
  });
  if (!response.ok) return 502;
  const result = await response.json();
  return typeof result?.id === "string" && result.id ? 200 : 502;
}
