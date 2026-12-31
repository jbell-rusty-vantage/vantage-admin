import { getServerEnv } from "@/lib/env/server";
import { oauthConfig } from "@/server/oauth/config";
import { publicJwk } from "@/server/oauth/keys";

export const dynamic = "force-dynamic";

/** Public key the Vantage MCP uses to check access tokens. */
export async function GET() {
  if (!oauthConfig()) return new Response(null, { status: 404 });
  return Response.json(
    { keys: [await publicJwk(getServerEnv().ADMIN_REFRESH_TOKEN_SECRET)] },
    { headers: { "cache-control": "public, max-age=300" } },
  );
}
