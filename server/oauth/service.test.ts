import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createLocalJWKSet, jwtVerify } from "jose";
import { authorizationServerMetadata, CHATGPT, OAUTH_CLIENTS, oauthConfig } from "./config";
import { publicJwk } from "./keys";
import {
  approve,
  denyLocation,
  exchangeToken,
  parseAuthorize,
  type CodeRecord,
  type ConnectionRecord,
  type OAuthDeps,
  type TokenResult,
} from "./service";

const config = { issuer: "https://admin.example.test", resource: "https://mcp.example.test/api/manager-mcp" };
const secret = "refresh-secret-for-tests-refresh-secret";
const OWNER = "65f0000000000000000000a1";
const verifier = "v".repeat(64);
const challenge = createHash("sha256").update(verifier).digest("base64url");

function setup() {
  const codes = new Map<string, CodeRecord>();
  const connections = new Map<string, ConnectionRecord>();
  const state = { now: Date.UTC(2026, 11, 24), version: 3 as number | null, codes, connections };
  const deps: OAuthDeps = {
    config,
    secret,
    now: () => state.now,
    owner: async (id) => (id === OWNER && state.version !== null ? { version: state.version, email: "owner@example.test" } : null),
    store: {
      saveCode: async (id, code) => void codes.set(id, code),
      takeCode: async (id) => {
        const code = codes.get(id) ?? null;
        codes.delete(id);
        return code;
      },
      saveConnection: async (id, connection) => void connections.set(id, connection),
      getConnection: async (id) => connections.get(id) ?? null,
      rotateConnection: async (id, from, at) => {
        const connection = connections.get(id);
        if (connection?.generation !== from) return false;
        connections.set(id, { ...connection, ...at, generation: from + 1 });
        return true;
      },
      deleteConnection: async (id) => void connections.delete(id),
    },
  };
  return { deps, state };
}

const request = { client: CHATGPT, redirectUri: CHATGPT.redirectUri, codeChallenge: challenge, state: "st4te", canWrite: false };

const authorizeParams = (change: Record<string, string | null> = {}) => {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: CHATGPT.id,
    redirect_uri: CHATGPT.redirectUri,
    scope: "vantage.read offline_access",
    state: "st4te",
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: config.resource,
  });
  for (const [key, value] of Object.entries(change)) {
    if (value === null) params.delete(key);
    else params.set(key, value);
  }
  return params;
};

async function newCode(deps: OAuthDeps): Promise<string> {
  const location = await approve(deps, request, OWNER);
  return new URL(location!).searchParams.get("code")!;
}
const redeem = (deps: OAuthDeps, code: string, change: Record<string, string> = {}) =>
  exchangeToken(deps, new URLSearchParams({
    grant_type: "authorization_code", client_id: CHATGPT.id, redirect_uri: CHATGPT.redirectUri,
    code, code_verifier: verifier, resource: config.resource, ...change,
  }));
const renew = (deps: OAuthDeps, refresh_token: string, client_id: string = CHATGPT.id) =>
  exchangeToken(deps, new URLSearchParams({ grant_type: "refresh_token", client_id, refresh_token }));
function tokens(result: TokenResult) {
  assert.ok(result.ok, JSON.stringify(result));
  return result.body;
}
const invalidGrant = { ok: false, error: "invalid_grant" };

test("OAuth is off without a valid public origin; metadata names this Admin as the issuer", () => {
  assert.equal(oauthConfig({}), null);
  assert.equal(oauthConfig({ ADMIN_PUBLIC_BASE_URL: "https://admin.example.test/path" }), null);
  const live = oauthConfig({ ADMIN_PUBLIC_BASE_URL: "https://admin.example.test/" })!;
  assert.equal(live.resource, "https://vantage-movers-mcp.vercel.app/api/manager-mcp");
  const metadata = authorizationServerMetadata(live);
  assert.equal(metadata.issuer, "https://admin.example.test");
  assert.equal("registration_endpoint" in metadata, false);
});

test("only an accepted app with its own return address passes; anything else never redirects", () => {
  assert.equal(parseAuthorize(config, authorizeParams()).kind, "ok");
  const others: Array<Record<string, string | null>> = [
    { client_id: "https://evil.example/client.json" },
    { client_id: null },
    { redirect_uri: "https://evil.example/callback" },
    { redirect_uri: `${CHATGPT.redirectUri}/x` },
    { redirect_uri: null },
  ];
  for (const change of others) assert.equal(parseAuthorize(config, authorizeParams(change)).kind, "invalid", JSON.stringify(change));
  const twice = authorizeParams();
  twice.append("redirect_uri", "https://evil.example");
  assert.equal(parseAuthorize(config, twice).kind, "invalid");
});

test("other bad requests return to the app with an error, the state and the issuer", () => {
  const rows: Array<[Record<string, string | null>, string]> = [
    [{ response_type: "token" }, "unsupported_response_type"],
    [{ code_challenge: null }, "invalid_request"],
    [{ code_challenge_method: "plain" }, "invalid_request"],
    [{ resource: "https://mcp.example.test/api/mcp" }, "invalid_target"],
    [{ resource: null }, "invalid_target"],
    [{ scope: "vantage.admin" }, "invalid_scope"],
  ];
  const check = (location: string, error: string) => {
    const url = new URL(location);
    assert.equal(url.origin + url.pathname, CHATGPT.redirectUri);
    assert.deepEqual(Object.fromEntries(url.searchParams), { error, state: "st4te", iss: config.issuer });
  };
  for (const [change, error] of rows) {
    const parsed = parseAuthorize(config, authorizeParams(change));
    assert.ok(parsed.kind === "redirect", error);
    check(parsed.location, error);
  }
  check(denyLocation(config, request), "access_denied");
});

test("approve and redeem: a 15-minute read token for the manager MCP only", async () => {
  const { deps, state } = setup();
  const code = await newCode(deps);
  assert.equal([...state.codes.keys()].includes(code), false, "the code itself is never stored");
  const body = tokens(await redeem(deps, code));
  const { payload, protectedHeader } = await jwtVerify(body.access_token, createLocalJWKSet({ keys: [await publicJwk(secret)] }), {
    issuer: config.issuer, audience: config.resource, currentDate: new Date(state.now),
  });
  assert.equal(payload.sub, OWNER);
  assert.equal(payload.scope, "vantage.read");
  assert.equal(payload.exp! - payload.iat!, 900);
  assert.equal(protectedHeader.typ, "at+jwt");
  assert.equal("d" in (await publicJwk(secret)), false, "the published key is public only");
});

test("changes need the Owner's own yes, survive a refresh, and never reach an older connection", async () => {
  const { deps, state } = setup();
  const claims = async (token: string) =>
    (await jwtVerify(token, createLocalJWKSet({ keys: [await publicJwk(secret)] }), { currentDate: new Date(state.now) })).payload;
  const codeFor = async (canWrite: boolean) => new URL((await approve(deps, { ...request, canWrite }, OWNER))!).searchParams.get("code")!;
  const asked = parseAuthorize(config, authorizeParams({ scope: "vantage.read vantage.write offline_access" }));
  assert.equal(asked.kind === "ok" && asked.request.canWrite, true);
  const plain = parseAuthorize(config, authorizeParams());
  assert.equal(plain.kind === "ok" && plain.request.canWrite, false);

  const granted = tokens(await redeem(deps, await codeFor(true)));
  assert.equal(granted.scope, "vantage.read vantage.write");
  const renewed = await claims(tokens(await renew(deps, granted.refresh_token)).access_token);
  assert.deepEqual([renewed.scope, renewed.email], ["vantage.read vantage.write", "owner@example.test"]);

  // "Allow reading only", and a connection saved before writing existed.
  const reading = tokens(await redeem(deps, await codeFor(false)));
  for (const connection of state.connections.values()) if (!connection.can_write) delete connection.can_write;
  for (const token of [reading.access_token, tokens(await renew(deps, reading.refresh_token)).access_token]) {
    const payload = await claims(token);
    assert.deepEqual([payload.scope, "email" in payload], ["vantage.read", false]);
  }
});

test("a code works once, for ten minutes, with its own verifier", async () => {
  const { deps, state } = setup();
  const used = await newCode(deps);
  assert.ok((await redeem(deps, used)).ok);
  assert.deepEqual(await redeem(deps, used), invalidGrant);
  assert.deepEqual(await redeem(deps, await newCode(deps), { code_verifier: "w".repeat(64) }), invalidGrant);
  assert.deepEqual(await redeem(deps, await newCode(deps), { redirect_uri: "https://evil.example" }), invalidGrant);
  assert.equal((await redeem(deps, await newCode(deps), { client_id: "x" })).ok, false);
  assert.equal((await redeem(deps, await newCode(deps), { resource: "https://mcp.example.test/api/mcp" })).ok, false);
  const late = await newCode(deps);
  state.now += 10 * 60_000;
  assert.deepEqual(await redeem(deps, late), invalidGrant);
});

test("refresh rotates; a quick retry gets the same token; an old token ends the connection", async () => {
  const { deps, state } = setup();
  const first = tokens(await redeem(deps, await newCode(deps))).refresh_token;
  const [a, b] = await Promise.all([renew(deps, first), renew(deps, first)]);
  const second = tokens(a).refresh_token;
  assert.notEqual(second, first);
  assert.equal(tokens(b).refresh_token, second);
  state.now += 5 * 60_000 + 1;
  const third = tokens(await renew(deps, second)).refresh_token;
  assert.deepEqual(await renew(deps, first), invalidGrant);
  assert.equal(state.connections.size, 0);
  assert.deepEqual(await renew(deps, third), invalidGrant);
});

test("a forged refresh token is refused without ending the real connection", async () => {
  const { deps, state } = setup();
  const real = tokens(await redeem(deps, await newCode(deps))).refresh_token;
  const [id, , mac] = real.split(".");
  for (const forged of [`${id}.2.${mac}`, `${id}.1.${"A".repeat(43)}`, "x", ""]) assert.deepEqual(await renew(deps, forged), invalidGrant);
  assert.equal(state.connections.size, 1);
  assert.ok((await renew(deps, real)).ok);
});

test("a password change, demotion or 90 idle days ends access", async () => {
  for (const change of [
    (state: ReturnType<typeof setup>["state"]) => { state.version = 4; },
    (state: ReturnType<typeof setup>["state"]) => { state.version = null; },
    (state: ReturnType<typeof setup>["state"]) => { state.now += 90 * 24 * 60 * 60_000; },
  ]) {
    const { deps, state } = setup();
    const token = tokens(await redeem(deps, await newCode(deps))).refresh_token;
    const pending = await newCode(deps);
    change(state);
    assert.deepEqual(await renew(deps, token), invalidGrant);
    assert.deepEqual(await redeem(deps, pending), invalidGrant);
  }
  const { deps, state } = setup();
  state.version = null;
  assert.equal(await approve(deps, { ...request, state: null }, OWNER), null);
});

const [, codex, claude, claudeCode] = OAUTH_CLIENTS;

test("each app returns only to its own address; a computer app may pick any port but nothing else", () => {
  const kind = (client_id: string, redirect_uri: string) => parseAuthorize(config, authorizeParams({ client_id, redirect_uri })).kind;
  assert.equal(kind(claude.id, "https://claude.ai/api/mcp/auth_callback"), "ok");
  for (const client of [codex, claudeCode]) {
    for (const good of ["http://127.0.0.1:1455/callback", "http://localhost:54321/callback", "http://localhost:65535/callback"]) {
      assert.equal(kind(client.id, good), "ok", good);
    }
    for (const bad of [
      "http://127.0.0.1/callback", "http://127.0.0.1:0/callback", "http://127.0.0.1:65536/callback", "https://127.0.0.1:1455/callback",
      "http://127.0.0.1:1455/callback/x", "http://127.0.0.1:1455/callback?x=1", "http://127.0.0.1:1455/callback#x", "http://127.0.0.1:1455/other",
      "http://localhost.evil.example:1455/callback", "http://127.0.0.1:1455@evil.example/callback", "http://localhost:1455@evil.example/callback",
      "http://evil.example:1455/callback", "http://127.0.0.2:1455/callback", "http://127.0.0.1:1455/callback\n", "loopback", CHATGPT.redirectUri,
    ]) assert.equal(kind(client.id, bad), "invalid", bad);
  }
  for (const client of [CHATGPT, claude]) assert.equal(kind(client.id, "http://localhost:1455/callback"), "invalid", client.name);
  assert.equal(kind(CHATGPT.id, claude.redirectUri), "invalid");
  assert.equal(kind(claude.id, "loopback"), "invalid");
});

test("codes and refresh tokens belong to one app; another app can neither use nor end them", async () => {
  const { deps, state } = setup();
  const redirect_uri = "http://127.0.0.1:1455/callback";
  const codexCode = async () => new URL((await approve(deps, { ...request, client: codex, redirectUri: redirect_uri }, OWNER))!).searchParams.get("code")!;
  assert.deepEqual(await redeem(deps, await codexCode(), { client_id: claudeCode.id, redirect_uri }), invalidGrant);
  assert.deepEqual(await redeem(deps, await codexCode(), { client_id: codex.id, redirect_uri: "http://127.0.0.1:1456/callback" }), invalidGrant);
  const granted = tokens(await redeem(deps, await codexCode(), { client_id: codex.id, redirect_uri })).refresh_token;
  assert.deepEqual(await renew(deps, granted), invalidGrant);
  assert.equal(state.connections.size, 1);
  assert.ok((await renew(deps, granted, codex.id)).ok);
});

test("a ChatGPT connection saved before other apps were accepted keeps working, for ChatGPT only", async () => {
  const { deps, state } = setup();
  const token = tokens(await redeem(deps, await newCode(deps))).refresh_token;
  for (const connection of state.connections.values()) delete connection.client_id;
  assert.deepEqual(await renew(deps, token, codex.id), invalidGrant);
  assert.ok((await renew(deps, token)).ok);
});
