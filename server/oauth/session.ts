import { cookies } from "next/headers";
import { getAccessTokenCookie, getSessionUserFromAccessToken, type SessionUser } from "@/server/auth";

export async function currentUser(): Promise<SessionUser | null> {
  const token = getAccessTokenCookie(await cookies());
  return token ? getSessionUserFromAccessToken(token) : null;
}

/** The sign-in page, returning to this same approval request afterwards. */
export function signInPath(query: URLSearchParams): string {
  return `/login?next=${encodeURIComponent(`/oauth/authorize?${query}`)}`;
}
