# Outreach Desk, Daily Operations, and Insights

## Sales Outreach Desk

Start at [`app/(desk)/outreach-desk/page.tsx`](../app/%28desk%29/outreach-desk/page.tsx) for `/outreach-desk?view=…`. [`session.ts`](../app/%28desk%29/outreach-desk/session.ts) resolves the signed-in viewer. [`desk-url.ts`](../components/outreach-desk/data/desk-url.ts) canonicalizes the frame and its filters. Owner and Manager default to Team (`view=team`), and Rep defaults to My outreach (`view=my`). All three can open Activity and Settings with capability-scoped controls. Owner also has All Numbers and Accounts. A generic Admin has no Desk access. The `lead` query key selects an Outreach subject ID.

Trace ordinary reads and commands through [`use-desk-reads.ts`](../components/outreach-desk/data/use-desk-reads.ts), [`use-desk-commands.ts`](../components/outreach-desk/data/use-desk-commands.ts), and the request builders and DTOs in [`lib/api/salesOutreach.ts`](../lib/api/salesOutreach.ts). Browser JSON requests use `/api/proxy/api/v1/admin/sales-outreach/*`. The [generic BFF](../app/api/proxy/%5B...path%5D/route.ts) checks the session and [`authorization.ts`](../server/auth/authorization.ts), which uses exact Rep and Manager method/path rules from [`outreach-desk-routes.ts`](../server/auth/outreach-desk-routes.ts). [`proxyForwardHeaders.ts`](../server/auth/proxyForwardHeaders.ts) signs the session actor and forwards command idempotency keys. The Main API applies its own capabilities, assignment and command authority in `src/routes/sales-outreach.routes.ts` and `src/services/salesOutreach/` in `vantage-movers-server`.

Live invalidation uses the separate [Outreach SSE BFF](../app/api/outreach-desk-live/route.ts) and [`server/outreach-desk-live.ts`](../server/outreach-desk-live.ts). [`use-desk-live.ts`](../components/outreach-desk/data/use-desk-live.ts) handles foreground reconnects and [`lib/query/salesOutreach.ts`](../lib/query/salesOutreach.ts) maps hints to read invalidations. The JSON DTOs carry authoritative state. See the [Desk packet](sales-outreach-desk/README.md) for policy and rollout history and the [performance notes](outreach-performance/README.md) for the performance panel.

### Priority Pool

Pool is a filter in [My outreach](../components/outreach-desk/views/my-view.tsx) and [Team outreach](../components/outreach-desk/views/team-view.tsx). The URL uses `workflow=pool`, while the queue request sends `queue_scope=pool`. Shared eligible rows include Unassigned Leads. A coordinator's Rep filter changes assigned-workload counts while shared rows remain visible. [`pool-status.tsx`](../components/outreach-desk/views/pool-status.tsx) presents `pool` status and `pool_summary`. The [Lead drawer](../components/outreach-desk/views/lead-panel.tsx) displays the assignee and actual caller, and hides Callback and Quoted controls. Server-verified capture completes the shared duty. `outreach_pool` invalidates every Desk read, and a detail 403/404 clears retained data and selection. Use the [Pool behavior guide](priority-pool.md) and [validation evidence](priority-pool-validation.md) for details, and [`estimates-freshness.tsx`](../components/automations/estimates-freshness.tsx) for the Owner Automations view of Pool refresh and historical discovery.

## Today (Owner): Pulse · Finance · Systems · Websites

Open `/` as the Owner. [`today-url.ts`](../components/today/today-url.ts) gives the Owner Pulse, Finance, Systems and Websites (approved second revision, December 17, 2026), and a Manager the Operations board only. `legacyOwnerTodayRedirect` sends an Owner's old links on: `?tab=money` → Finance, `?tab=team` → Pulse's Sales reps section (`#sales-reps`), `?tab=operations&lane=…` → the matching queue. [`today-page.tsx`](../components/today/today-page.tsx) renders the header ("Thursday, Dec 17 · 2:30 PM ET") and each tab's window at the right of the strip.

**Pulse (T1).** [`pulse-view.tsx`](../components/today/pulse-view.tsx) is pure over its props; `PulseTab` owns the reads, and [`pulse-model.ts`](../components/today/pulse-model.ts) holds the rules (comparison chips, rep cells, totals).
- Totals, spend, Source companies, bookings per rep and callbacks due come from the Owner-only `GET /api/v1/admin/today/summary` ([client](../lib/api/todaySummary.ts)), which compares with yesterday at the same New York time. Callbacks due includes overdue appointments of any age and outstanding appointments through the end of today in New York. The server checks the active plan against its evaluated outcome. A missing comparison reads "Unavailable", a zero baseline "New" (or "—"), and a failed section says so; nothing falls back to another count. Lower cancels are good; spend is neutral.
- Bookings to finish is the Bookings badge's own count (`newBookingCount` over Granot operations health: new jobs only), with no comparison. The Owner's sidebar Today badge is that count plus unassigned leads ([`use-sidebar-badges.ts`](../components/layout/use-sidebar-badges.ts)); a Manager's still uses the board's open intakes.
- The Outreach Desk row and Sales reps use the Desk team read for today and for yesterday (`useTeam(business_day)`): calls against each day's frozen goal with a check when met, Off / No goal / Unknown, and the footers "Yesterday N of M hit goal" and "Today A / G calls".
- Finance shows the earlier Money view until T2. Systems and Websites point to the existing pages until T3 and T4.
- Styles: [`app/styles/today.css`](../app/styles/today.css) (container queries on `.tp-root`). Mock mode serves the summary and the Granot health read ([`lib/api/todayMock.ts`](../lib/api/todayMock.ts)). The proxy refuses `/api/v1/admin/today/*` to everyone but the Owner ([`authorization.ts`](../server/auth/authorization.ts)), and so does the server.

## Today → Daily Operations

Open `/?tab=operations`. [`next.config.ts`](../next.config.ts) redirects `/daily` there and sends old lane deep links to `/?tab=operations&view=lanes&lane=…`. [`today-url.ts`](../components/today/today-url.ts) limits Manager to Operations, while Owner has all Today tabs. [`today-page.tsx`](../components/today/today-page.tsx) mounts [`daily-shell.tsx`](../components/daily/daily-shell.tsx) with Board and Lanes views.

The [dashboard shell](../components/layout/dashboard-shell.tsx) mounts one [`DailyOperationsReadProvider`](../components/daily/daily-read-provider.tsx) for the board and [milestone toast](../components/daily/milestone-toast.tsx). [`dailyOperationsReadCoordinator.ts`](../lib/dailyOperationsReadCoordinator.ts) shares a single foreground request, polls at most once a minute, backs off after failures, and clears data on access refusal. The [board BFF](../app/api/daily-operations-board/route.ts) validates the current Owner or Manager session and uses [`server/daily-operations-read.ts`](../server/daily-operations-read.ts) to sign `GET /api/v1/admin/daily-operations/board`. The [legacy live handler](../app/api/daily-operations-live/route.ts) preserves the authenticated upstream 204 for older clients. The Main API owns the versioned board snapshot, events and milestones in `src/routes/daily-operations-admin.routes.ts` in `vantage-movers-server`.

Explicit Load earlier uses `/events`. Operations supplementary reads use five-minute `/goal-summary` (Owner and Manager) and `/lead-spend-summary` (Owner), under `/api/v1/admin/daily-operations`. Pulse uses `/lead-spend`. See the [Daily Operations read guide](daily-operations-efficiency.md) for lifecycle and access details.

## Insights → Analytics

Owner and Admin open `/insights` at [`app/(dashboard)/insights/page.tsx`](../app/%28dashboard%29/insights/page.tsx). [`next.config.ts`](../next.config.ts) maps older `/analytics` links, including Geography and Text to booked to Sources, and Receiver Agents to Team. [`lib/insights/url.ts`](../lib/insights/url.ts) owns the tab, Sources basis and compare selection, and delegates period, comparison dates and source filters to [`lib/api/insights.ts`](../lib/api/insights.ts).

[`analytics-page.tsx`](../components/insights/analytics/analytics-page.tsx) fetches `GET /api/v1/admin/insights/analytics` through `/api/proxy`. It supplies Overview, Sources, Team, and Bookings & cancellations. [`reviews-tab.tsx`](../components/insights/analytics/reviews-tab.tsx) reads the separate `/api/v1/admin/insights/reviews` endpoint. The same client module also serves the Owner-only [Desk lead-cost card](../components/outreach-desk/views/lead-cost-card.tsx) through `/api/v1/admin/insights/allocation-cost`. `vantage-movers-server/src/routes/insights-admin.routes.ts` and `src/services/insights/` own authorization and report calculations. Admin's chart, table and formatting helpers live in [`lib/insights/`](../lib/insights/).

## Offline verification

Run these focused checks from the Admin repo with dependencies installed. They use fixtures, request stubs and pure helpers.

```powershell
node --import tsx --test tests/outreach-desk/desk-url.test.ts tests/outreach-desk/pool.test.ts tests/pool-automations-freshness.test.ts server/auth/outreachDeskAccess.test.ts
node --import tsx --test tests/daily-read-access.test.ts lib/dailyOperationsReadCoordinator.test.ts server/daily-operations-read.test.ts
node --import tsx --test tests/today-render.test.ts tests/today-url.test.ts tests/dashboard-nav.test.ts
node --import tsx --test lib/insights/url.test.ts lib/insights/bookings.test.ts
```
