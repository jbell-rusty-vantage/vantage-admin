import { createHmac, createPrivateKey, createPublicKey, hkdfSync, timingSafeEqual } from "node:crypto";
import { calculateJwkThumbprint, SignJWT, type JWK } from "jose";

/**
 * Both keys are derived from ADMIN_REFRESH_TOKEN_SECRET with separate labels, so there is no extra secret to manage.
 * Rotating that secret signs every connection out. The MCP only ever sees the public half.
 */
const derive = (secret: string, label: string) => Buffer.from(hkdfSync("sha256", secret, "", `vantage-oauth/${label}`, 32));

const ED25519_PKCS8_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

function signingKey(secret: string) {
  return createPrivateKey({
    key: Buffer.concat([ED25519_PKCS8_PREFIX, derive(secret, "access-token-ed25519")]),
    format: "der",
    type: "pkcs8",
  });
}

export async function publicJwk(secret: string): Promise<JWK> {
  const jwk = createPublicKey(signingKey(secret)).export({ format: "jwk" }) as JWK;
  return { ...jwk, alg: "EdDSA", use: "sig", kid: await calculateJwkThumbprint(jwk) };
}

export async function signMcpAccessToken(
  secret: string,
  claims: { issuer: string; audience: string; subject: string; clientId: string; scope: string; email?: string; issuedAt: number; expiresAt: number },
): Promise<string> {
  const { kid } = await publicJwk(secret);
  return new SignJWT({ client_id: claims.clientId, scope: claims.scope, ...(claims.email ? { email: claims.email } : {}) })
    .setProtectedHeader({ alg: "EdDSA", typ: "at+jwt", kid })
    .setIssuer(claims.issuer)
    .setAudience(claims.audience)
    .setSubject(claims.subject)
    .setIssuedAt(claims.issuedAt)
    .setExpirationTime(claims.expiresAt)
    .sign(signingKey(secret));
}

const refreshMac = (secret: string, id: string, generation: number) =>
  createHmac("sha256", derive(secret, "refresh-token-hmac")).update(`${id}.${generation}`).digest();

export function refreshTokenFor(secret: string, id: string, generation: number): string {
  return `${id}.${generation}.${refreshMac(secret, id, generation).toString("base64url")}`;
}

/** The connection and generation a refresh token names, or null when it was not issued here. */
export function readRefreshToken(secret: string, token: string): { id: string; generation: number } | null {
  const match = /^([A-Za-z0-9_-]{22})\.(\d{1,9})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return null;
  const [, id, rawGeneration, mac] = match;
  const generation = Number(rawGeneration);
  return timingSafeEqual(Buffer.from(mac, "base64url"), refreshMac(secret, id, generation)) ? { id, generation } : null;
}
