# Vantage Admin implementation map

Vantage Admin owns the Next.js pages, Admin users and sessions, and browser-facing API handlers. The main server owns operational Leads, Bookings, Granot, outreach, reporting and Sheet Sync. Operations Server owns transportation pricing and live Mongo Health metadata. The website editor uses the isolated preview API.

## Find the workflow

| Start from | Implementation and proof |
| --- | --- |
| Leads, Bookings, Cancellations, Conflicts, To finish, Reconciliation, Granot lifecycle, or Verify in Master Sheet | [Lead and Booking operations](lead-operations-code-map.md) · [Booking intake in Admin](lead-operations-code-map.md#booking-intake-in-admin) |
| Today, Daily Operations, Outreach Desk or Priority Pool | [Outreach and reporting](outreach-and-reporting-code-map.md) · [Today role redirects and counts](outreach-and-reporting-code-map.md#today-routing-and-pulse) · [Desk role gates](outreach-and-reporting-code-map.md#desk-v2--december-18-2026) · [Short screens and work filters](outreach-and-reporting-code-map.md#queue-scrolling-and-work-filters) · [Binder and clipboard data](outreach-and-reporting-code-map.md#booked-binder-priority-and-copying) |
| Automations and scheduled Granot freshness | [`EstimatesFreshnessCard`](../components/automations/estimates-freshness.tsx) calls [`fetchEstimatesFreshness`](../lib/api/estimatesFreshness.ts) through the main-server proxy's Owner-only `GET /api/v1/admin/granot-automation/runs/freshness`. The main server schedules and applies work. [Freshness tests](../tests/estimates-freshness.test.ts) |
| Systems, Setup, Admin users, pricing, or website previews | [Systems and Setup](#systems-and-setup) |
| Connecting ChatGPT, Codex or Claude to Vantage, or a connection that stopped working | [Connect ChatGPT, Codex or Claude](#connect-chatgpt-codex-or-claude) |
| Login, unexpected redirect, 401 or 403 from a dashboard request | [Session and API boundaries](#session-and-api-boundaries) |

For navigation and active section matching, see [`dashboard-nav.tsx`](../components/layout/dashboard-nav.tsx), [`setup-links.ts`](../lib/setup/setup-links.ts) and [`next.config.ts`](../next.config.ts) for permanent redirects. The route groups `(dashboard)`, `(desk)` and `(public)` organize layouts and are omitted from browser URLs.

## Sign-in and dashboard visuals

[Login shell](../components/layout/login-shell.tsx) and [`LoginForm`](../components/layout/login-form.tsx) use [login.css](../app/styles/login.css) and local DM Sans. A locked submission requires both `response.ok` and `body.ok === true` to show success. `router.replace(destination(next))` starts immediately, then `router.refresh()`. `destination` accepts local slash-prefixed paths and falls back to `/` for double slashes, slash followed by backslash, tabs and line breaks. [Login browser checks](../tests/e2e/login.spec.ts) exercise failures, retries, deep links and all four role landings.

[Brand mark](../components/brand/brand-logo.tsx) and [typed icons](../components/ui/crm/icons.ts) use the approved 7c SVG paths. The dashboard sidebar and mobile bar share [navigation](../components/layout/dashboard-nav.tsx). Only Bookings gets a navigation count. [Studio marks](studio-marks.md) are local and separate from operational lead source logos.

For a new `public/` asset add the exact served path to `PUBLIC_ASSET_PATHS` in [routeGuard.ts](../server/auth/routeGuard.ts). The [guard inventory test](../server/auth/routeGuard.test.ts) checks the public folder. [Admin UI browser checks](../tests/e2e/admin-ui.spec.ts) cover navigation, brand assets, densities, filters and record stepping.

**7c record filters.** [`CrmSelect`](../components/ui/crm/primitives.tsx) keeps a native select. [record-list.css](../app/styles/record-list.css) applies `@supports (appearance: base-select)` to `.record-controls select`, `.record-filters select` and `select.record-picker`. Supported browsers get a customized `::picker(select)` with scroll shadows. Others keep their platform menu. Desk uses a [separate select wrapper](outreach-and-reporting-code-map.md#queue-scrolling-and-work-filters).

## Lead and booking workspaces

[Leads](../components/leads/leads-workspace.tsx) and [All bookings](../components/bookings/bookings-workspace.tsx) keep filters in the URL and the Rows or Cards preference in local storage. The [list stylesheet](../app/styles/record-list.css) uses the width available inside the shell. Lead kind totals appear only for queried channels. The sidebar and mobile bar show only the Owner’s new bookings to finish.

The [record frame](../components/records/record-page.tsx) preserves list stepping and return links. Both records use the [milestone view](../components/records/record-timeline.tsx) with the existing Job Number timeline response, including the full evidence view. No additional archive or outreach read runs here. Connect opens from eligible Owner cards with `connect=1` and the record checks eligibility again. See [record tests](../tests/record-pages.test.ts) and [card tests](../tests/bookings-card.test.ts).

For exact preference keys, cross-page movement, Owner-only Connect checks and shared timeline evidence, see [Rows, Cards and record actions](lead-operations-code-map.md#rows-cards-and-record-actions).

## Local mock mode

Build and screenshot pages without the main API. With `OUTREACH_DESK_MOCK=desk` (or `m1`), [`server/outreach-desk-mock.ts`](../server/outreach-desk-mock.ts) answers matching proxy reads from fictional data, after the same session, role and path checks as a real call. It is refused on a Vercel production deployment.

1. Start the local admin-user Mongo: Docker container `vantage-admin-preview-mongo` on `127.0.0.1:27189` (`tests/e2e/global-setup.ts` seeds the e2e users).
2. Export every value of `E2E_ENV` from [`playwright.config.ts`](../playwright.config.ts) (all local placeholders, including `OUTREACH_DESK_MOCK=desk`), then run `pnpm exec next dev -p 3100`.
3. [Global setup](../tests/e2e/global-setup.ts) seeds the local e2e users. Use [`signIn`](../tests/e2e/helpers.ts) with a synthetic [test user](../tests/e2e/users.ts). Use `E2E_BASE_URL=http://localhost:3100` to reuse that server. `E2E_CHROME=1` selects installed Chrome. Set `E2E_DESK_PROOF` to a fresh evidence folder before running `pnpm exec playwright test tests/e2e/desk-v2.spec.ts`. With no base URL Playwright manages the mock server itself.

| Mocked reads | Fictional data |
| --- | --- |
| Leads, Bookings, Cancellations lists and records (read-only) | [`lib/api/recordsMock.ts`](../lib/api/recordsMock.ts): ids like `mock-form-1`, `mock-call-1`, `mock-booking-1`, `mock-booking-2` (cancelled) |
| Bookings → Conflicts (Keep as is holds per process) | [`lib/api/bookingConflictsMock.ts`](../lib/api/bookingConflictsMock.ts) |
| Granot cases (To finish, reviews) and a small agent and merchant catalog | [`lib/api/granotCasesMock.ts`](../lib/api/granotCasesMock.ts) |
| Systems → Sheets (Admin keeps the legacy queue URL) | [`lib/api/sheetQueueMock.ts`](../lib/api/sheetQueueMock.ts) |
| Outreach Desk, All Numbers, Systems | `lib/api/salesOutreachMock.ts`, `lib/api/allNumbersMock.ts`, `lib/api/systemsMock.ts` |
| Today: Daily Operations snapshot, lead spend, lead cost by rep | `tests/outreach-desk/fixtures/synthetic-daily.ts`, `synthetic-insights.ts` |
| Owner Today › Pulse summary and Granot operations health (Bookings to finish reads 3) | [`lib/api/todayMock.ts`](../lib/api/todayMock.ts) |

The mock handles selected Desk commands with synthetic replies. Record reads and save receipts have different coverage. Use [the mock handler](../server/outreach-desk-mock.ts) to check a route and keep the upstream URL local, since unmatched calls can fall through. For Review and Receipt use render tests. Measure the dashboard inside `#dashboard-main` and the Desk in [its own viewport](outreach-and-reporting-code-map.md#queue-scrolling-and-work-filters).

## Session and API boundaries

1. [`proxy.ts`](../proxy.ts) runs `applyAuthRouteGuard` and `applyRoleRouteGuard` from [`routeGuard.ts`](../server/auth/routeGuard.ts) for page requests. The [dashboard layout](<../app/(dashboard)/layout.tsx>) then resolves the current Mongo-backed session and mounts the dashboard shell and [query provider](../lib/query/client.tsx). The [Desk layout](<../app/(desk)/outreach-desk/layout.tsx>) owns that separate shell. Session creation, validation and refresh are in [`server/auth/session.ts`](../server/auth/session.ts); cookie handlers are under [`app/api/auth/`](../app/api/auth).
2. Browser requests to the main server go through `/api/proxy/api/v1/…`. [`handleProxyRequest`](<../app/api/proxy/[...path]/route.ts>) resolves the current session, refreshes its cookies when needed, and checks [`canProxyVantagePath`](../server/auth/authorization.ts) by role, HTTP method and backend path. [`proxyForwardHeaders`](../server/auth/proxyForwardHeaders.ts) builds the trusted actor headers, and [`requestVantageApi`](../server/vantage-api/client.ts) calls the configured main-server origin. For Registry clients, [`registryRequestJson`](../lib/api/registryRequest.ts) maps the error envelope and request ID.
3. Page visibility and API access have separate checks. Use the session and route handler for a 401, the role/method/path allowlist and trusted actor forwarding for a 403, and the upstream service contract for a refused operation. Dedicated pricing, Mongo Health and CMS handlers have their own gates below. The public `/employee-booking` page answers 404 unless `EMPLOYEE_BOOKING_PUBLIC_ENABLED` is `true` (default `false`). The same flag gates its dedicated [options](../app/api/employee-booking/options/route.ts) and [submit](../app/api/employee-booking/submit/route.ts) handlers.

For a local role or proxy change, run:

```powershell
node --import tsx --test server/auth/routeGuard.test.ts server/auth/authorization.test.ts server/auth/proxyForwardHeaders.test.ts
```

## Connect ChatGPT, Codex or Claude

Admin is the sign-in (OAuth 2.1 authorization server) for the manager endpoint of `vantage-movers-mcp`. The Owner adds that endpoint in ChatGPT or Claude, or installs the Vantage plugin in Codex or Claude Code, then signs in here and presses Allow. An app that asks for `vantage.write` gets two choices: **Allow reading and changes** or **Allow reading only**. Connections made before that stay read-only until the Owner reconnects.

- [`config.ts`](../server/oauth/config.ts) pins the four accepted apps (ChatGPT, Codex, Claude and Claude Code, each by its published id and return address) and the one resource. Codex and Claude Code run on the person's computer, so they return to a local address on any port. Another program there could pose as them, which is why the approval page names the computer. There is no client registration. Everything answers 404 until `ADMIN_PUBLIC_BASE_URL` is set. Its origin is the issuer and must equal the MCP's `VANTAGE_ADMIN_ORIGIN` (default `https://vantage-admin-rho.vercel.app`).
- [`/oauth/authorize`](<../app/(auth)/oauth/authorize/page.tsx>) is the approval page and [`/api/oauth/authorize`](../app/api/oauth/authorize/route.ts) handles its buttons. [`/api/oauth/token`](../app/api/oauth/token/route.ts), [`/api/oauth/jwks`](../app/api/oauth/jwks/route.ts) and [`/.well-known/oauth-authorization-server`](../app/.well-known/oauth-authorization-server/route.ts) are called by the apps and the MCP.
- [`service.ts`](../server/oauth/service.ts) holds the rules: one-time ten-minute codes with PKCE, whether the connection may write (`can_write`), 15-minute access tokens, rotating refresh tokens, and a connection that ends after 90 idle days. Every refresh checks that the user is still an active Owner with the same `token_version`, so a password change, deactivation or role change ends it within 15 minutes.
- [`keys.ts`](../server/oauth/keys.ts) derives both keys from `ADMIN_REFRESH_TOKEN_SECRET`. Rotating that secret disconnects every app. The MCP only reads the public key.
- Mongo collections `oauth_codes` and `oauth_connections` expire by themselves and hold no usable token.

```powershell
node --import tsx --test server/oauth/service.test.ts server/auth/routeGuard.test.ts
```

## Systems and Setup

The [grouped workspace guide](grouped-workspaces.md) covers the Systems overview, Registry, identities, cross-workspace links, field verification and frozen reports. The older location and detail URLs below are still supported.

| Surface | Where to trace it |
| --- | --- |
| `/systems?tab=locations` | [`SystemsPage`](../components/systems/systems-page.tsx) mounts locations, Reporting Sheets capacity, and the compact Operations disk reading. [`fetchSystemsLocations`, `patchSystemsLocations` and `fetchSystemsCapacity`](../lib/api/systems.ts) go through the main-server proxy to `/api/v1/admin/systems/locations` and `/api/v1/admin/systems/capacity`. The shared [capacity projection](../components/systems/database-projection.tsx) uses the main server's daily data. |
| `/systems?tab=mongo` | [`MongoHealth`](../components/systems/mongo-health.tsx) reads summary every minute and collection inventory every five minutes while visible. [`MongoIndexDetails`](../components/systems/mongo-index-details.tsx) mounts when a collection row expands. [`fetchMongoIndexes`](../lib/api/mongoHealth.ts) calls `GET /api/mongo-health/collections/:name/indexes`. [The handler](<../app/api/mongo-health/[...path]/route.ts>) calls [`handleHealthRequest` and `healthHeaders`](../server/mongo-health/proxy.ts), requiring a current Owner and signing the exact empty-body target in the `mongo-health` scope for Operations. [Mongo Health contract](mongo-health.md) |
| `/setup` and its sections | `/setup` opens the Registry overview. [`SetupShell`](../components/setup/setup-shell.tsx) renders the section navigation. [Setup links](../lib/setup/setup-links.ts) list Lead sources, Lead costs, People, Merchants, Carriers, Connections, Website, Change history and Transportation pricing. Registry editors use [`lib/api/operationsRegistry.ts`](../lib/api/operationsRegistry.ts), [feature clients in `lib/api/`](../lib/api) and the main-server proxy. Admin account management uses [`/api/admin-users`](../app/api/admin-users/route.ts) and [`server/users/`](../server/users) against the Admin auth store. |
| `/setup/transportation-pricing` | [`TransportationPricingSection`](../components/setup/transportation-pricing-section.tsx) calls [`saveConfiguration`](../lib/transportation-pricing.ts) for draft creation, draft write, preview and publish. The client calls [`/api/operations-pricing/*`](<../app/api/operations-pricing/[...path]/route.ts>). [`handlePricingRequest`](../server/operations-pricing/proxy.ts) checks current Owner access, same-origin writes and a strict allowlist. [Pricing protocol](../server/operations-pricing/protocol.ts) signs the serialized outbound body for Operations in the `transportation-pricing` scope. [Editor and retry behavior](transportation-pricing.md) |
| `/setup/website` | [`cms-workspace.tsx`](../components/setup/website/cms-workspace.tsx) and [`cmsRequest`](../lib/api/sitePreviewCms.ts) use [`/api/site-preview-cms/*`](<../app/api/site-preview-cms/[...path]/route.ts>). [`handleCmsRequest` and `cmsTarget`](../server/site-preview/proxy.ts) gate current Owner, same-origin writes and the fixed isolated preview API. Save and restore use revision checks. The live review archive is a separate read-only view. [Website editor contract](preview-website-cms.md) |

For the dedicated Operations and CMS proxy checks, run:

```powershell
node --import tsx --test tests/mongo-health.test.ts server/mongo-health/proxy.test.ts tests/transportation-pricing.test.ts server/operations-pricing/protocol.test.ts lib/api/sitePreviewCms.test.ts server/site-preview/proxy.test.ts
```

These tests exercise the Admin boundary with synthetic data and mocked upstreams. Use the workflow-specific guide for local browser verification. In the sibling checkouts, use `vantage-movers-server/docs/operations/implementation-map.md` for main-server internals and `vantage-operations-server/docs/code-map.md` for Operations API internals.
