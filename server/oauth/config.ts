import { inviteBaseUrl } from "@/server/users/http";

/**
 * The only OAuth clients. Each app identifies itself with the document published at its `id`, which lists where it
 * returns, so both are pinned here: nothing is registered or fetched at runtime.
 * `redirectUri: "loopback"` is an app on the person's own computer, listening on a port it picks each time.
 */
export type OAuthClient = { name: string; id: string; redirectUri: string };
export const CHATGPT: OAuthClient = {
  name: "ChatGPT",
  id: "https://chatgpt.com/oauth/client.json",
  redirectUri: "https://chatgpt.com/connector_platform_oauth_redirect",
};
export const OAUTH_CLIENTS: readonly OAuthClient[] = [
  CHATGPT,
  { name: "Codex", id: "https://chatgpt.com/oauth/codex/client.json", redirectUri: "loopback" },
  { name: "Claude", id: "https://claude.ai/oauth/mcp-oauth-client-metadata", redirectUri: "https://claude.ai/api/mcp/auth_callback" },
  { name: "Claude Code", id: "https://claude.ai/oauth/claude-code-client-metadata", redirectUri: "loopback" },
];

export const clientById = (id: string | null): OAuthClient | undefined => OAUTH_CLIENTS.find((client) => client.id === id);

/** Exact match, except the port of a loopback address (RFC 8252 section 7.3). */
export function acceptsRedirect(client: OAuthClient, redirectUri: string): boolean {
  if (client.redirectUri !== "loopback") return redirectUri === client.redirectUri;
  const port = /^http:\/\/(?:127\.0\.0\.1|localhost):(\d{1,5})\/callback$/.exec(redirectUri)?.[1];
  return port !== undefined && Number(port) > 0 && Number(port) <= 65_535;
}

export const READ_SCOPE = "vantage.read";
/** Create, change and delete leads, bookings and cancellations. Always asked for on top of reading, never alone. */
export const WRITE_SCOPE = "vantage.write";
export const OAUTH_SCOPES = [READ_SCOPE, WRITE_SCOPE, "offline_access"] as const;

const PRODUCTION_MCP_RESOURCE = "https://vantage-movers-mcp.vercel.app/api/manager-mcp";

export type OAuthConfig = { issuer: string; resource: string };

/** Null (every OAuth route answers 404) until ADMIN_PUBLIC_BASE_URL names this Admin's public origin. */
export function oauthConfig(env: Record<string, string | undefined> = process.env): OAuthConfig | null {
  const issuer = inviteBaseUrl(env.ADMIN_PUBLIC_BASE_URL ?? "");
  return issuer ? { issuer, resource: env.VANTAGE_MCP_RESOURCE_URL?.trim() || PRODUCTION_MCP_RESOURCE } : null;
}

export function authorizationServerMetadata({ issuer }: OAuthConfig) {
  return {
    issuer,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    token_endpoint: `${issuer}/api/oauth/token`,
    jwks_uri: `${issuer}/api/oauth/jwks`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: OAUTH_SCOPES,
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  };
}
