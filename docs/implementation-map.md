# Vantage Admin implementation map

Vantage Admin owns the Next.js pages, Admin users and sessions, and browser-facing API handlers. The main server owns operational Leads, Bookings, Granot, outreach, reporting and Sheet Sync. Operations Server owns transportation pricing and live Mongo Health metadata. The website editor uses the isolated preview API.

## Find the workflow

| Start from | Implementation and proof |
| --- | --- |
| Leads, Bookings, Cancellations, To finish, Reconciliation, Granot lifecycle, or Verify in Master Sheet | [Lead and Booking operations](lead-operations-code-map.md) |
| Today, Daily Operations, Outreach Desk, Priority Pool, or Insights | [Outreach and reporting](outreach-and-reporting-code-map.md) · [Desk v2 roles, scrolling and browser checks](outreach-and-reporting-code-map.md#desk-v2--december-18-2026) |
| Automations and scheduled Granot freshness | [`EstimatesFreshnessCard`](../components/automations/estimates-freshness.tsx) calls [`fetchEstimatesFreshness`](../lib/api/estimatesFreshness.ts) through the main-server proxy's Owner-only `GET /api/v1/admin/granot-automation/runs/freshness`. The main server schedules and applies work. [Freshness tests](../tests/estimates-freshness.test.ts) |
| Systems, Setup, Admin users, pricing, or website previews | [Systems and Setup](#systems-and-setup) |
| Login, unexpected redirect, 401 or 403 from a dashboard request | [Session and API boundaries](#session-and-api-boundaries) |

For navigation and active section matching, see [`dashboard-nav.tsx`](../components/layout/dashboard-nav.tsx), [`setup-links.ts`](../lib/setup/setup-links.ts) and [`next.config.ts`](../next.config.ts) for permanent redirects. The route groups `(dashboard)`, `(desk)` and `(public)` organize layouts and are omitted from browser URLs.

## Sign-in and dashboard visuals

[Login shell](../components/layout/login-shell.tsx) and [login form](../components/layout/login-form.tsx) use [login.css](../app/styles/login.css) and the local DM Sans family. Only an OK response with `ok: true` starts the exit. The router navigates immediately. Test failure, retry, deep links and all role landings in [login.spec.ts](../tests/e2e/login.spec.ts).

[Brand mark](../components/brand/brand-logo.tsx) and [typed icons](../components/ui/crm/icons.ts) use the approved 7c SVG paths. The dashboard sidebar and mobile bar share [navigation](../components/layout/dashboard-nav.tsx). Only Bookings gets a navigation count. [Studio marks](studio-marks.md) are local and separate from operational lead source logos.

## Lead and booking workspaces

[Leads](../components/leads/leads-workspace.tsx) and [All bookings](../components/bookings/bookings-workspace.tsx) keep filters in the URL and the Rows or Cards preference in local storage. The [list stylesheet](../app/styles/record-list.css) uses the width available inside the shell. Lead kind totals appear only for queried channels. The sidebar and mobile bar show only the Owner’s new bookings to finish.

The [record frame](../components/records/record-page.tsx) preserves list stepping and return links. Both records use the [milestone view](../components/records/record-timeline.tsx) with the existing Job Number timeline response, including the full evidence view. No additional archive or outreach read runs here. Connect opens from eligible Owner cards with `connect=1` and the record checks eligibility again. See [record tests](../tests/record-pages.test.ts) and [card tests](../tests/bookings-card.test.ts).

List sort, filter rows, expanded filters and reconciliation search filters use the record-list stylesheet. The browser owns option groups, keyboard navigation and touch selection. Browsers supporting `appearance: base-select` get the custom picker with scroll shadows. Other browsers retain their platform menu. [Admin UI browser checks](../tests/e2e/admin-ui.spec.ts) cover densities, filters, navigation and research notes.

## Local mock mode

Build and screenshot pages without the main API. With `OUTREACH_DESK_MOCK=desk` (or `m1`), [`server/outreach-desk-mock.ts`](../server/outreach-desk-mock.ts) answers matching proxy reads from fictional data, after the same session, role and path checks as a real call. It is refused on a Vercel production deployment.

1. Start the local admin-user Mongo: Docker container `vantage-admin-preview-mongo` on `127.0.0.1:27189` (`tests/e2e/global-setup.ts` seeds the e2e users).
2. Export every value of `E2E_ENV` from [`playwright.config.ts`](../playwright.config.ts) (all local placeholders, including `OUTREACH_DESK_MOCK=desk`), then run `pnpm exec next dev -p 3100`.
3. Sign in from the page with a same-origin `fetch("/api/auth/login")` as the e2e Owner in [`tests/e2e/users.ts`](../tests/e2e/users.ts).

| Mocked reads | Fictional data |
| --- | --- |
| Leads, Bookings, Cancellations lists and records (read-only) | [`lib/api/recordsMock.ts`](../lib/api/recordsMock.ts): ids like `mock-form-1`, `mock-call-1`, `mock-booking-1`, `mock-booking-2` (cancelled) |
| Granot cases (To finish, reviews) and a small agent and merchant catalog | [`lib/api/granotCasesMock.ts`](../lib/api/granotCasesMock.ts) |
| Bookings → Sheet queue | [`lib/api/sheetQueueMock.ts`](../lib/api/sheetQueueMock.ts) |
| Outreach Desk, All Numbers, Systems | `lib/api/salesOutreachMock.ts`, `lib/api/allNumbersMock.ts`, `lib/api/systemsMock.ts` |
| Today: Daily Operations snapshot, lead spend, lead cost by rep | `tests/outreach-desk/fixtures/synthetic-daily.ts`, `synthetic-insights.ts` |
| Owner Today › Pulse summary and Granot operations health (Bookings to finish reads 3) | [`lib/api/todayMock.ts`](../lib/api/todayMock.ts) |

Writes are refused, so cover Review and Receipt steps with render tests. Any read without a mock still goes to `VANTAGE_API_BASE_URL` and fails: add a mock for each new read a page needs. Check layouts at 320, 736 and 1024 px with same-origin iframes and compare `scrollWidth` on `main.crm-scroll`.

## Session and API boundaries

1. [`proxy.ts`](../proxy.ts) runs `applyAuthRouteGuard` and `applyRoleRouteGuard` from [`routeGuard.ts`](../server/auth/routeGuard.ts) for page requests. The [dashboard layout](<../app/(dashboard)/layout.tsx>) then resolves the current Mongo-backed session and mounts the dashboard shell and [query provider](../lib/query/client.tsx). The [Desk layout](<../app/(desk)/outreach-desk/layout.tsx>) owns that separate shell. Session creation, validation and refresh are in [`server/auth/session.ts`](../server/auth/session.ts); cookie handlers are under [`app/api/auth/`](../app/api/auth).
2. Browser requests to the main server go through `/api/proxy/api/v1/…`. [`handleProxyRequest`](<../app/api/proxy/[...path]/route.ts>) resolves the current session, refreshes its cookies when needed, and checks [`canProxyVantagePath`](../server/auth/authorization.ts) by role, HTTP method and backend path. [`proxyForwardHeaders`](../server/auth/proxyForwardHeaders.ts) builds the trusted actor headers, and [`requestVantageApi`](../server/vantage-api/client.ts) calls the configured main-server origin. For Registry clients, [`registryRequestJson`](../lib/api/registryRequest.ts) maps the error envelope and request ID.
3. Page visibility and API access have separate checks. Use the session and route handler for a 401, the role/method/path allowlist and trusted actor forwarding for a 403, and the upstream service contract for a refused operation. Dedicated pricing, Mongo Health and CMS handlers have their own gates below. The public, feature-flagged `/employee-booking` form has dedicated [options](../app/api/employee-booking/options/route.ts) and [submit](../app/api/employee-booking/submit/route.ts) handlers.

For a local role or proxy change, run:

```powershell
node --import tsx --test server/auth/routeGuard.test.ts server/auth/authorization.test.ts server/auth/proxyForwardHeaders.test.ts
```

## Systems and Setup

| Surface | Where to trace it |
| --- | --- |
| `/systems?tab=locations` (default) | [`SystemsPage`](../components/systems/systems-page.tsx) mounts locations, Reporting Sheets capacity, and the compact Operations disk reading. [`fetchSystemsLocations`, `patchSystemsLocations` and `fetchSystemsCapacity`](../lib/api/systems.ts) go through the main-server proxy to `/api/v1/admin/systems/locations` and `/api/v1/admin/systems/capacity`. The shared [capacity projection](../components/systems/database-projection.tsx) uses the main server's daily data. |
| `/systems?tab=mongo` | [`MongoHealth`](../components/systems/mongo-health.tsx) reads summary every minute and collection inventory every five minutes while visible. [`MongoIndexDetails`](../components/systems/mongo-index-details.tsx) mounts when a collection row expands. [`fetchMongoIndexes`](../lib/api/mongoHealth.ts) calls `GET /api/mongo-health/collections/:name/indexes`. [The handler](<../app/api/mongo-health/[...path]/route.ts>) calls [`handleHealthRequest` and `healthHeaders`](../server/mongo-health/proxy.ts), requiring a current Owner and signing the exact empty-body target in the `mongo-health` scope for Operations. [Mongo Health contract](mongo-health.md) |
| `/setup` and its sections | `/setup` redirects to Lead sources. [`SetupShell`](../components/setup/setup-shell.tsx) renders the section navigation. [Setup links](../lib/setup/setup-links.ts) list Lead sources, Lead costs, People, Merchants, Carriers, Connections, Website, Change history and Transportation pricing. Registry editors use [`lib/api/operationsRegistry.ts`](../lib/api/operationsRegistry.ts), [feature clients in `lib/api/`](../lib/api) and the main-server proxy. Admin account management uses [`/api/admin-users`](../app/api/admin-users/route.ts) and [`server/users/`](../server/users) against the Admin auth store. |
| `/setup/transportation-pricing` | [`TransportationPricingSection`](../components/setup/transportation-pricing-section.tsx) calls [`saveConfiguration`](../lib/transportation-pricing.ts) for draft creation, draft write, preview and publish. The client calls [`/api/operations-pricing/*`](<../app/api/operations-pricing/[...path]/route.ts>). [`handlePricingRequest`](../server/operations-pricing/proxy.ts) checks current Owner access, same-origin writes and a strict allowlist. [Pricing protocol](../server/operations-pricing/protocol.ts) signs the serialized outbound body for Operations in the `transportation-pricing` scope. [Editor and retry behavior](transportation-pricing.md) |
| `/setup/website` | [`cms-workspace.tsx`](../components/setup/website/cms-workspace.tsx) and [`cmsRequest`](../lib/api/sitePreviewCms.ts) use [`/api/site-preview-cms/*`](<../app/api/site-preview-cms/[...path]/route.ts>). [`handleCmsRequest` and `cmsTarget`](../server/site-preview/proxy.ts) gate current Owner, same-origin writes and the fixed isolated preview API. Save and restore use revision checks. The live review archive is a separate read-only view. [Website editor contract](preview-website-cms.md) |

For the dedicated Operations and CMS proxy checks, run:

```powershell
node --import tsx --test tests/mongo-health.test.ts server/mongo-health/proxy.test.ts tests/transportation-pricing.test.ts server/operations-pricing/protocol.test.ts lib/api/sitePreviewCms.test.ts server/site-preview/proxy.test.ts
```

These tests exercise the Admin boundary with synthetic data and mocked upstreams. Use the workflow-specific guide for local browser verification. In the sibling checkouts, use `vantage-movers-server/docs/operations/implementation-map.md` for main-server internals and `vantage-operations-server/docs/code-map.md` for Operations API internals.
