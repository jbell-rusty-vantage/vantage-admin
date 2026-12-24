import type { NextRequest } from "next/server";
import studioAssets from "@/server/studio/generated/assets.json";
import { NextResponse } from "next/server";
import { canAccessDashboardPath } from "./authorization";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "./cookies";
import { verifyAccessToken } from "./tokens";

/** Public pages required for Twilio A2P campaign registration (no auth). */
export const PUBLIC_LEGAL_PATHS = ["/privacy-policy", "/terms-and-conditions"] as const;
export const PUBLIC_APP_PATHS = ["/employee-booking"] as const;

export const DASHBOARD_PATH_PREFIXES = [
  "/",
  "/leads",
  "/insights",
  "/setup",
  "/studio",
  "/form-leads",
  "/duplicate-form-leads",
  "/call-leads",
  "/duplicate-call-leads",
  "/bookings",
  "/cancellations",
  "/intakes",
  "/sales-intelligence",
  "/outreach-desk",
  "/manual",
  "/extension",
  "/job-timeline",
  "/search",
  "/analytics",
  "/operations-registry",
  "/settings",
  "/testimonials",
  "/reporting",
  "/ingestion",
  "/automations",
] as const;

/** Sales Outreach Desk (ADM-1): where the edge guard sends a rep or a manager who asks for any other page. */
export const REP_HOME_PATH = "/outreach-desk";
export const MANAGER_HOME_PATH = "/outreach-desk";

/** Connect ChatGPT, Codex or Claude (`server/oauth`): the page checks the Owner session itself so a sign-in keeps the whole request. */
export const OAUTH_AUTHORIZE_PAGE = "/oauth/authorize";

/** Public set-password page for an invite link (page itself is Team 2's U8). */
export const ACCEPT_INVITE_PAGE = "/accept-invite";

/**
 * The files in `public/` (served at the site root) plus the App Router icon.
 * Exact paths, not an extension pattern: a dynamic page segment such as
 * `/form-leads/x.png` must not pass as an asset (V-T3 M11).
 * `routeGuard.test.ts` keeps this list equal to the `public/` folder.
 */
export const PUBLIC_ASSET_PATHS: ReadonlySet<string> = new Set([
  "/services/extension.png",
  "/services/mongo.svg",
  "/services/sheets.png",
  ...studioAssets,
  "/favicon.ico",
  "/file.svg",
  "/globe.svg",
  "/next.svg",
  "/vercel.svg",
  "/window.svg",
  "/vantage/skyline.svg",
  "/vantage/allied.webp",
  "/vantage/safe-ship.webp",
  "/vantage/mayflower.webp",
  "/vantage/vantagelogo.png",
  "/vantage/vantage-mark.png",
  // Harbor Blue dashboard artwork: source company icons and rep portraits (docs/company-logos.md).
  "/companies/dashboard/10best.webp",
  "/companies/dashboard/best-relocation.webp",
  "/companies/dashboard/getmovers.webp",
  "/companies/dashboard/granot.webp",
  "/companies/dashboard/natural-intelligence.webp",
  "/companies/dashboard/tbm-prime.webp",
  "/companies/dashboard/vantage-mark.webp",
  "/vantage/outreach-avatars-v2/austin.webp",
  "/vantage/outreach-avatars-v2/brian.webp",
  "/vantage/outreach-avatars-v2/dylan.webp",
  "/vantage/outreach-avatars-v2/house.webp",
  "/vantage/outreach-avatars-v2/josh.webp",
  "/vantage/outreach-avatars-v2/nick.webp",
  "/vantage/outreach-avatars-v2/patrick.webp",
  "/vantage/outreach-avatars-v2/roys.webp",
  "/vantage/outreach-avatars-v2/sil.webp",
]);

/** Next build output and the exact public assets: never gated by role. */
function isStaticAssetPath(pathname: string): boolean {
  return pathname.startsWith("/_next/") || PUBLIC_ASSET_PATHS.has(pathname);
}

/** Pages that never need a session: login, the API, public and legal pages, static assets. */
function isSessionFreePath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname.startsWith("/api/") ||
    pathname === OAUTH_AUTHORIZE_PAGE ||
    pathname === "/.well-known/oauth-authorization-server" ||
    isStaticAssetPath(pathname) ||
    [...PUBLIC_APP_PATHS, ...PUBLIC_LEGAL_PATHS, ACCEPT_INVITE_PAGE].some(
      (path) => pathname === path || pathname.startsWith(`${path}/`),
    )
  );
}

export function shouldProtectPath(pathname: string): boolean {
  if (
    pathname === "/login" ||
    pathname.startsWith("/api/") ||
    PUBLIC_APP_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`)) ||
    PUBLIC_LEGAL_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
  ) {
    return false;
  }

  if (
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname.match(/\.(?:svg|png|jpg|jpeg|gif|webp|ico)$/)
  ) {
    return false;
  }

  return DASHBOARD_PATH_PREFIXES.some((prefix) =>
    prefix === "/" ? pathname === "/" : pathname.startsWith(prefix),
  );
}

export function hasAuthCookie(request: Pick<NextRequest, "cookies">): boolean {
  return (
    Boolean(request.cookies.get(ACCESS_TOKEN_COOKIE)?.value) ||
    Boolean(request.cookies.get(REFRESH_TOKEN_COOKIE)?.value)
  );
}

export function applyAuthRouteGuard(request: NextRequest): NextResponse | null {
  const { pathname } = request.nextUrl;
  const authenticated = hasAuthCookie(request);

  if (!shouldProtectPath(pathname) || authenticated) {
    return null;
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

/**
 * S8-USERS: role gate at the request boundary for roles whose pages do not
 * gate themselves. Owner and Admin keep today's behaviour (layouts and the API
 * enforce it). A verified rep is denied every page outside its allowlist
 * (`canAccessDashboardPath`), whatever the path's extension; only the
 * session-free pages and the exact static assets pass (V-T3 M11).
 *
 * An access-token cookie that can't be verified (expired, bad signature,
 * malformed) is "no session": the page redirects to /login, as the dashboard
 * layout would, instead of falling through. No access-token cookie at all is
 * left to `applyAuthRouteGuard` and the layout, as before.
 */
export function applyRoleRouteGuard(request: NextRequest): NextResponse | null {
  const { pathname } = request.nextUrl;
  // Every page that is not session-free, including dashboard pages missing
  // from DASHBOARD_PATH_PREFIXES (for example /daily or /granot-lifecycle).
  if (isSessionFreePath(pathname)) {
    return null;
  }
  const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!accessToken) {
    return null;
  }
  let role: string;
  try {
    role = verifyAccessToken(accessToken).role;
  } catch {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }
  if (role === "owner" || role === "admin") {
    return null;
  }
  if ((role === "rep" || role === "manager") && canAccessDashboardPath(role, pathname)) {
    return null;
  }
  // Every other page redirects a rep or a manager to the Outreach Desk (ADM-1). The paths each reaches are
  // `REP_DASHBOARD_PATHS` / `MANAGER_DASHBOARD_PATHS`; a refusal is a redirect rather than a plain 403.
  if (role === "rep") {
    return NextResponse.redirect(new URL(REP_HOME_PATH, request.url));
  }
  if (role === "manager") {
    return NextResponse.redirect(new URL(MANAGER_HOME_PATH, request.url));
  }
  return new NextResponse("Forbidden.", { status: 403, headers: { "content-type": "text/plain" } });
}
