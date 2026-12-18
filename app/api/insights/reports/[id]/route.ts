import { z } from "zod";
import { defaultUsersDeps, resolveSessionActor } from "@/server/users/wiring";
import { requestVantageApi } from "@/server/vantage-api/client";
import { setTrustedAdminHeaders } from "@/server/auth/trustedProxyHeaders";
import { renderReport, reportSchema } from "@/server/insights/report";
import { sendReport } from "@/server/insights/delivery";

type Context = { params: Promise<{ id: string }> };
const failure = (status: number) => Response.json({ ok: false }, { status, headers: { "Cache-Control": "no-store" } });
async function handle(request: Request, context: Context) {
  try {
    const actor = await resolveSessionActor();
    if (!actor || actor.role !== "owner") return failure(actor ? 403 : 401);
    const { id } = await context.params;
    if (!/^[a-f0-9]{64}$/.test(id)) return failure(400);
    const url = new URL(request.url);
    const delivery = request.method === "POST";
    if (
      delivery &&
      (request.headers.get("origin") !== url.origin ||
        request.headers.get("sec-fetch-site") === "cross-site" ||
        !request.headers.get("content-type")?.startsWith("application/json"))
    )
      return failure(403);
    const path = "api/v1/admin/insights/reports/" + id;
    const headers = new Headers();
    setTrustedAdminHeaders(headers, actor, { method: "GET", path });
    const result = await requestVantageApi(path, { headers, method: "GET" });
    if (result.kind !== "json") return failure(502);
    const report = reportSchema.parse(result.data);
    if (report.report_id !== id) return failure(502);
    if (delivery) {
      const body = z.strictObject({ recipient: z.string().regex(/^[a-f0-9]{24}$/) }).safeParse(await request.json());
      if (!body.success) return failure(400);
      const user = await defaultUsersDeps().users.findById(body.data.recipient);
      const status = await sendReport(report, user, fetch, {
        key: process.env.INSIGHTS_RESEND_API_KEY,
        from: process.env.INSIGHTS_REPORT_FROM,
      });
      return status === 200 ? Response.json({ ok: true }) : failure(status);
    }
    const bytes = await renderReport(report);
    const mode = url.searchParams.has("download") ? "attachment" : "inline";
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Cache-Control": "private, no-store",
        "Content-Disposition": mode + '; filename="vantage-' + report.current.range.start + '.pdf"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return failure(502);
  }
}
export const GET = handle;
export const POST = handle;
