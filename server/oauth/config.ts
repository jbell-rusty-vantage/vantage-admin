import { inviteBaseUrl } from "@/server/users/http";

/**
 * The only OAuth client. ChatGPT identifies itself with this published document and returns to this one address
 * (https://chatgpt.com/oauth/client.json), so both are pinned: nothing is registered or fetched at runtime.
 */
export const CHATGPT_CLIENT = {
  name: "ChatGPT",
  id: "https://chatgpt.com/oauth/client.json",
  redirectUri: "https://chatgpt.com/connector_platform_oauth_redirect",
} as const;

export const READ_SCOPE = "vantage.read";
export const OAUTH_SCOPES = [READ_SCOPE, "offline_access"] as const;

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
