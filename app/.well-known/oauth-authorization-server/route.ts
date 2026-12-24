import { authorizationServerMetadata, oauthConfig } from "@/server/oauth/config";

export const dynamic = "force-dynamic";

/** RFC 8414 discovery: ChatGPT reads it to find the sign-in, token and key addresses. */
export function GET() {
  const config = oauthConfig();
  return config ? Response.json(authorizationServerMetadata(config)) : new Response(null, { status: 404 });
}
