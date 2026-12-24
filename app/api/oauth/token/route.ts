import { exchangeToken } from "@/server/oauth/service";
import { oauthDeps } from "@/server/oauth/wiring";

const NO_STORE = { "cache-control": "no-store" };
const refuse = (error: string, status = 400) => Response.json({ error }, { status, headers: NO_STORE });

/** Called by ChatGPT's servers, never by a browser. Tokens and codes are never logged. */
export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/x-www-form-urlencoded")) return refuse("invalid_request");
    const body = await request.text();
    if (body.length > 8_192) return refuse("invalid_request");
    const deps = await oauthDeps();
    if (!deps) return new Response(null, { status: 404 });
    const result = await exchangeToken(deps, new URLSearchParams(body));
    return result.ok ? Response.json(result.body, { headers: NO_STORE }) : refuse(result.error, result.error === "invalid_client" ? 401 : 400);
  } catch (error) {
    console.error("oauth.token_error", error instanceof Error ? error.name : "unknown");
    return refuse("server_error", 503);
  }
}
