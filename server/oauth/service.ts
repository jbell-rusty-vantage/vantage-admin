import { createHash, randomBytes } from "node:crypto";
import { acceptsRedirect, CHATGPT, clientById, OAUTH_SCOPES, READ_SCOPE, WRITE_SCOPE, type OAuthClient, type OAuthConfig } from "./config";
import { readRefreshToken, refreshTokenFor, signMcpAccessToken } from "./keys";

const CODE_TTL_MS = 10 * 60_000;
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
/** A connection ends after this long without use. */
const CONNECTION_TTL_MS = 90 * 24 * 60 * 60_000;
/** A refresh repeated this soon (lost response, two requests at once) gets the same new token instead of a sign-out. */
const REFRESH_RETRY_MS = 5 * 60_000;

export type CodeRecord = {
  user_id: string;
  token_version: number;
  client_id: string;
  redirect_uri: string;
  /** The Owner also allowed changes. Missing means reading only. */
  can_write?: boolean;
  code_challenge: string;
  expires_at: Date;
};
export type ConnectionRecord = {
  user_id: string;
  token_version: number;
  /** Missing on connections made before Codex and Claude were accepted: those are all ChatGPT. */
  client_id?: string;
  /** Missing on connections made before writing existed: those stay read-only until the Owner reconnects. */
  can_write?: boolean;
  generation: number;
  created_at: Date;
  rotated_at: Date;
  expires_at: Date;
};

export type OAuthStore = {
  saveCode(id: string, code: CodeRecord): Promise<void>;
  /** Reads and deletes in one step, so a code works once. */
  takeCode(id: string): Promise<CodeRecord | null>;
  saveConnection(id: string, connection: ConnectionRecord & { client_id: string }): Promise<void>;
  getConnection(id: string): Promise<ConnectionRecord | null>;
  /** Moves to the next generation only if `from` is still current. */
  rotateConnection(id: string, from: number, at: { rotated_at: Date; expires_at: Date }): Promise<boolean>;
  deleteConnection(id: string): Promise<void>;
};

export type OAuthDeps = {
  config: OAuthConfig;
  secret: string;
  store: OAuthStore;
  /** The user's current token_version and email while they are an active Owner; otherwise null. */
  owner(userId: string): Promise<{ version: number; email: string } | null>;
  now(): number;
};

export type AuthorizeRequest = { client: OAuthClient; redirectUri: string; codeChallenge: string; state: string | null; canWrite: boolean };
export type ParsedAuthorize =
  /** Not an accepted app and return address: show an error, never redirect. */
  | { kind: "invalid" }
  | { kind: "redirect"; location: string }
  | { kind: "ok"; request: AuthorizeRequest };

function callback(
  config: OAuthConfig,
  { redirectUri, state }: Pick<AuthorizeRequest, "redirectUri" | "state">,
  result: Record<string, string>,
): string {
  const url = new URL(redirectUri);
  for (const [key, value] of Object.entries(result)) url.searchParams.set(key, value);
  if (state !== null) url.searchParams.set("state", state);
  url.searchParams.set("iss", config.issuer);
  return url.href;
}

export function parseAuthorize(config: OAuthConfig, params: URLSearchParams): ParsedAuthorize {
  const repeated = [...params.keys()].some((key, index, keys) => keys.indexOf(key) !== index);
  const client = clientById(params.get("client_id"));
  const redirectUri = params.get("redirect_uri") ?? "";
  if (repeated || !client || !acceptsRedirect(client, redirectUri)) return { kind: "invalid" };
  const state = params.get("state");
  const refuse = (error: string): ParsedAuthorize => ({ kind: "redirect", location: callback(config, { redirectUri, state }, { error }) });
  if (params.get("response_type") !== "code") return refuse("unsupported_response_type");
  const codeChallenge = params.get("code_challenge") ?? "";
  if (params.get("code_challenge_method") !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(codeChallenge)) return refuse("invalid_request");
  if (params.get("resource") !== config.resource) return refuse("invalid_target");
  const scopes = (params.get("scope") ?? "").split(" ").filter(Boolean);
  if (scopes.some((scope) => !(OAUTH_SCOPES as readonly string[]).includes(scope))) return refuse("invalid_scope");
  return { kind: "ok", request: { client, redirectUri, codeChallenge, state, canWrite: scopes.includes(WRITE_SCOPE) } };
}

export function denyLocation(config: OAuthConfig, request: AuthorizeRequest): string {
  return callback(config, request, { error: "access_denied" });
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("base64url");

/** The Owner pressed Allow: issue a one-time code and return where to send the browser. Null if no longer an Owner. */
export async function approve(deps: OAuthDeps, request: AuthorizeRequest, userId: string): Promise<string | null> {
  const owner = await deps.owner(userId);
  if (!owner) return null;
  const code = randomBytes(32).toString("base64url");
  await deps.store.saveCode(sha256(code), {
    user_id: userId,
    token_version: owner.version,
    client_id: request.client.id,
    can_write: request.canWrite,
    redirect_uri: request.redirectUri,
    code_challenge: request.codeChallenge,
    expires_at: new Date(deps.now() + CODE_TTL_MS),
  });
  return callback(deps.config, request, { code });
}

export type TokenResult =
  | { ok: true; body: { access_token: string; token_type: "Bearer"; expires_in: number; refresh_token: string; scope: string } }
  | { ok: false; error: "invalid_request" | "invalid_client" | "invalid_grant" | "invalid_target" | "unsupported_grant_type" };

export async function exchangeToken(deps: OAuthDeps, params: URLSearchParams): Promise<TokenResult> {
  if ([...params.keys()].some((key, index, keys) => keys.indexOf(key) !== index)) return { ok: false, error: "invalid_request" };
  const client = clientById(params.get("client_id"));
  if (!client) return { ok: false, error: "invalid_client" };
  const resource = params.get("resource");
  if (resource !== null && resource !== deps.config.resource) return { ok: false, error: "invalid_target" };
  switch (params.get("grant_type")) {
    case "authorization_code":
      return redeemCode(deps, client, params);
    case "refresh_token":
      return refresh(deps, client, params.get("refresh_token") ?? "");
    default:
      return { ok: false, error: "unsupported_grant_type" };
  }
}

const invalidGrant: TokenResult = { ok: false, error: "invalid_grant" };

async function redeemCode(deps: OAuthDeps, client: OAuthClient, params: URLSearchParams): Promise<TokenResult> {
  const verifier = params.get("code_verifier") ?? "";
  const code = params.get("code") ?? "";
  if (!code || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return { ok: false, error: "invalid_request" };
  const record = await deps.store.takeCode(sha256(code));
  if (!record || record.expires_at.getTime() <= deps.now() || record.code_challenge !== sha256(verifier)) return invalidGrant;
  if (record.client_id !== client.id || record.redirect_uri !== params.get("redirect_uri")) return invalidGrant;
  const owner = await deps.owner(record.user_id);
  if (owner?.version !== record.token_version) return invalidGrant;
  const holder = { userId: record.user_id, email: owner.email, canWrite: record.can_write === true };

  const id = randomBytes(16).toString("base64url");
  const at = new Date(deps.now());
  await deps.store.saveConnection(id, {
    user_id: record.user_id,
    token_version: record.token_version,
    client_id: client.id,
    can_write: holder.canWrite,
    generation: 1,
    created_at: at,
    rotated_at: at,
    expires_at: new Date(at.getTime() + CONNECTION_TTL_MS),
  });
  return issue(deps, client, holder, id, 1);
}

async function refresh(deps: OAuthDeps, client: OAuthClient, token: string): Promise<TokenResult> {
  const named = readRefreshToken(deps.secret, token);
  if (!named) return invalidGrant;
  const { id, generation } = named;
  let connection = await deps.store.getConnection(id);
  if (!connection || connection.expires_at.getTime() <= deps.now()) return invalidGrant;
  if ((connection.client_id ?? CHATGPT.id) !== client.id) return invalidGrant;
  // A password change, deactivation or role change ends the connection.
  const owner = await deps.owner(connection.user_id);
  if (!owner || owner.version !== connection.token_version) {
    await deps.store.deleteConnection(id);
    return invalidGrant;
  }
  const holder = { userId: connection.user_id, email: owner.email, canWrite: connection.can_write === true };
  if (generation === connection.generation) {
    const now = deps.now();
    const at = { rotated_at: new Date(now), expires_at: new Date(now + CONNECTION_TTL_MS) };
    if (await deps.store.rotateConnection(id, generation, at)) return issue(deps, client, holder, id, generation + 1);
    connection = await deps.store.getConnection(id);
    if (!connection) return invalidGrant;
  }
  if (generation === connection.generation - 1 && deps.now() - connection.rotated_at.getTime() <= REFRESH_RETRY_MS) {
    return issue(deps, client, holder, id, connection.generation);
  }
  // An old token came back: someone else may hold it, so end the connection.
  await deps.store.deleteConnection(id);
  return invalidGrant;
}

async function issue(
  deps: OAuthDeps,
  client: OAuthClient,
  holder: { userId: string; email: string; canWrite: boolean },
  connectionId: string,
  generation: number,
): Promise<TokenResult> {
  const issuedAt = Math.floor(deps.now() / 1000);
  const scope = holder.canWrite ? `${READ_SCOPE} ${WRITE_SCOPE}` : READ_SCOPE;
  return {
    ok: true,
    body: {
      access_token: await signMcpAccessToken(deps.secret, {
        issuer: deps.config.issuer,
        audience: deps.config.resource,
        subject: holder.userId,
        clientId: client.id,
        scope,
        // The main server records who made a change; a read-only token has no use for it.
        ...(holder.canWrite ? { email: holder.email } : {}),
        issuedAt,
        expiresAt: issuedAt + ACCESS_TOKEN_TTL_SECONDS,
      }),
      token_type: "Bearer",
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: refreshTokenFor(deps.secret, connectionId, generation),
      scope,
    },
  };
}
