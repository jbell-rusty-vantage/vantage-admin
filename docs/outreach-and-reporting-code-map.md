# Outreach Desk, Daily Operations, and Insights

## Sales Outreach Desk

Start at [`app/(desk)/outreach-desk/page.tsx`](../app/%28desk%29/outreach-desk/page.tsx) for `/outreach-desk?view=…`. [`session.ts`](../app/%28desk%29/outreach-desk/session.ts) resolves the signed-in viewer. [`desk-url.ts`](../components/outreach-desk/data/desk-url.ts) canonicalizes the frame and its filters. Owner and Manager default to Team (`view=team`), and Rep defaults to My work (`view=my`). All three can open Activity. Settings follows `permitted_views`. Owner has configuration access, Manager has attendance when active, and Rep has no Settings view. Owner also has All Numbers and Accounts. A generic Admin has no Desk access. The `lead` query key selects an Outreach subject ID.

Trace ordinary reads and commands through [`use-desk-reads.ts`](../components/outreach-desk/data/use-desk-reads.ts), [`use-desk-commands.ts`](../components/outreach-desk/data/use-desk-commands.ts), and the request builders and DTOs in [`lib/api/salesOutreach.ts`](../lib/api/salesOutreach.ts). Browser JSON requests use `/api/proxy/api/v1/admin/sales-outreach/*`. The [generic BFF](../app/api/proxy/%5B...path%5D/route.ts) checks the session and [`authorization.ts`](../server/auth/authorization.ts), which uses exact Rep and Manager method/path rules from [`outreach-desk-routes.ts`](../server/auth/outreach-desk-routes.ts). [`proxyForwardHeaders.ts`](../server/auth/proxyForwardHeaders.ts) signs the session actor and forwards command idempotency keys. The Main API applies its own capabilities, assignment and command authority in `src/routes/sales-outreach.routes.ts` and `src/services/salesOutreach/` in `vantage-movers-server`.

Live invalidation uses the separate [Outreach SSE BFF](../app/api/outreach-desk-live/route.ts) and [`server/outreach-desk-live.ts`](../server/outreach-desk-live.ts). [`use-desk-live.ts`](../components/outreach-desk/data/use-desk-live.ts) handles foreground reconnects and [`lib/query/salesOutreach.ts`](../lib/query/salesOutreach.ts) maps hints to read invalidations. The JSON DTOs carry authoritative state. See the [Desk packet](sales-outreach-desk/README.md) for policy and rollout history and the [performance notes](outreach-performance/README.md) for the performance panel.

### Desk v2 · December 18, 2026

- [Team overview](../components/outreach-desk/views/team-view.tsx) keeps frozen goal days and live workload separate. `agent` selects a rep. The local `assigned` override in Needs attention accepts an agent ID, `unassigned` or `all`. The existing `unassigned=true` deep link still works. Workflow, state, search, priority and move dates apply only to the cursor-paged queue. Its response has no exhaustive workflow totals. The overdue cards have no exact queue equivalent.
- `view=team&section=performance` opens [`RepPerformance`](../components/outreach-desk/views/rep-performance.tsx) for Owner and Manager. `usePerformance(weekStart)` calls `GET /api/v1/admin/sales-outreach/performance?week_start=…`. Only Owner mounts [`LeadCostCard`](../components/outreach-desk/views/lead-cost-card.tsx) for `GET /api/v1/admin/insights/allocation-cost` through [`fetchInsightsAllocation`](../lib/api/insights.ts). The two periods are independent. [Settings](../components/outreach-desk/views/settings-view.tsx) enables `useConfiguration(owner)` and the editor only for Owner. A Manager with attendance access gets `capabilities.cadence_summary` and the permitted day override. Never issue the allocation-cost or full `GET /api/v1/admin/sales-outreach/configuration` read for Manager.
- [`canAccessDashboardPath` and `canProxyVantagePath`](../server/auth/authorization.ts) check page and BFF access separately. [`MANAGER_OUTREACH_ROUTES`](../server/auth/outreach-desk-routes.ts) includes the Rep allowlist plus exact Team and performance GETs and assignment and day-override PATCHes. Neither private read is allowed. [The Desk layout](../app/%28desk%29/outreach-desk/layout.tsx) sends a generic Admin to `/`. The proxy refuses that role’s Desk JSON calls and [the stream](../app/api/outreach-desk-live/route.ts) also refuses it. API access remains subject to the main server’s own signed actor and assignment checks.
- [Lead panel](../components/outreach-desk/views/lead-panel.tsx) uses `GET /outreach/:id` with the Outreach **subject ID** for policy, history, restrictions, active plan and evaluated outcome. The separate full Leads record lookup and its Assign control belong to O2/O4. Granot launch and session-pilot controls remain unmounted. Their implementations and command routes remain available in source.
- [How the Desk decides](../components/outreach-desk/views/desk-rules.tsx) reads configured priority mappings and the callback window from the Owner's existing configuration read. The Manager gets the permitted capabilities schedule only. Regular calls pause through the appointment date. Texts continue. The main API remains the authority for eligibility, restrictions, credit and deadlines.
- [December 18 refinement](https://github.com/jbell-rusty-vantage/vantage-admin/commit/48d110833dd949a037b09254c987c5a3eda67f1f) added two unit cases and nine Desk browser cases. The [Activity follow-up](https://github.com/jbell-rusty-vantage/vantage-admin/commit/6336b0b95f1810cd88a359eff528cfeba91a0840) keeps the selected identity in view when rows wrap after docking. Local checks covered 1,185 unit passes, 15 skips and 79 mock Chrome cases. See [Admin Production CI](https://github.com/jbell-rusty-vantage/vantage-admin/actions/workflows/vercel-admin-production.yml) and the [deployed API documentation checkpoint](https://github.com/jbell-rusty-vantage/vantage-movers-server/actions/runs/50280880081). The [API map](https://github.com/jbell-rusty-vantage/vantage-movers-server/blob/033504e64cb5675866ba59cecb7c6df2cb4a2543/docs/operations/implementation-map.md#today-callbacks-and-outreach-desk) traces the existing contract.

### Queue scrolling and work filters

[`DeskViewport`](../components/outreach-desk/shell/viewport.tsx) follows the visual viewport. The Desk is outside `#dashboard-main`. [My work and Work queue](../components/outreach-desk/views/my-view.tsx) and [Activity](../components/outreach-desk/views/activity-view.tsx) use [`Workspace`, `Selection` and `Surface`](../components/outreach-desk/views/workspace.tsx) and [Desk CSS](../components/outreach-desk/styles/outreach-desk.css). The document, shell, summary and `.od-workspace__intro` have no scroll range of their own.

| Available space | Scroll owner |
| --- | --- |
| Desktop above 920 CSS px | `.od-workspace__main` scrolls the queue and `.od-panel-scroll` scrolls the detail independently. The intro spans both columns. |
| Short desktop or wrapped warnings | The compact rules tighten gaps and combine tabs and filters when they fit. `fitIntro` measures at full grid width even after a warning clears. Above 55% of frame height, `data-flow` moves the intro and queue into the single `.od-workspace__lane` scroller. The detail independently uses the full height. |
| 920 CSS px or narrower | `.od-workspace` owns the list including the intro. The detail opens in a native full-screen dialog. The anchor follows the first visible subject across refreshes and resizes. Previous and Next step through the filtered order and can fetch the next cursor. |
| Ordinary views | `.od-scroll` owns page movement. Team, Numbers and Accounts use dialog surfaces. A short rail can scroll independently. |

[`QueueFilters`](../components/outreach-desk/views/sort-guide.tsx) uses [`DeskSelect`](../components/outreach-desk/primitives.tsx) with `.od-work-state` in My work, Work queue and Team’s Needs attention. The wrapper owns the focus ring and chevron. A native select keeps keyboard and touch behavior, with `appearance: base-select` where supported. [`useDeskUrl`](../components/outreach-desk/data/use-desk-url.ts) and [`canonicalDeskQuery`](../components/outreach-desk/data/desk-url.ts) retain other filters and history. `useQueue` passes the result to [`salesOutreachQueueQuery`](../lib/api/salesOutreach.ts). **Needs contact** (`needs_contact`) omits `state` in both URL and request. **All active** sends `state=all_active` in both. Activity fixes `all_active` with descending `last_interaction` and has no work selector.

[Browser regression suite](../tests/e2e/desk-v2.spec.ts) records scroll and client sizes, rectangles and screenshots at top, bottom and return. It also checks warning flow, drawer focus, expansion, history, paging, keyboard and touch. Run `pnpm exec playwright test tests/e2e/desk-v2.spec.ts` with [local mocks](implementation-map.md#local-mock-mode).

### Booked binder, priority and copying

- [`GoalCard`](../components/outreach-desk/views/my-view.tsx) uses `useRepDays`. Calls, goal and remaining refer to the requested business day. Overdue leads, calls due and texts due are live values. A real zero, no goal, pending confirmation, partial coverage and failed refresh are separate states. No total is derived from a queue page.
- [`BinderCard`](../components/outreach-desk/views/binder-card.tsx) calls `useRepMetrics` when `rep_metrics` is advertised. `GET /api/v1/admin/sales-outreach/rep-metrics` is self-scoped for Rep and uses `agent_id` for a selected rep. The trigger says **Booked binder** and **Today**. Use `official_binder.today` and `official_binder.week_to_date` (Monday through today) with the server’s inclusive New York windows. The rep’s gross allocation excludes cancelled bookings. Missing dates or amounts produce known-subtotal warnings. Known zero remains $0.00 and missing results stay unavailable. The selected goal day and list filters do not change these amounts. [Server contract](https://github.com/jbell-rusty-vantage/vantage-movers-server/blob/main/docs/knowledge/services/sales-outreach-desk.md#rep-money-reads--october-14-owner-overnight-amendment) · [Render checks](../tests/outreach-desk/binder-card.test.ts)
- [`LeadIdentity`](../components/outreach-desk/views/lead-identity.tsx) renders `row.priority_raw` in queue, attention and Activity rows, and `detail.priority.raw` with `detail.priority.uncertain` on the card. Zero is valid. Missing values read “Priority unknown”. [`workflowPill`](../components/outreach-desk/lib/format.ts) describes the workflow separately. New, Quoted and Pool do not imply a code.
- [`CopyButton`](../components/outreach-desk/primitives.tsx) copies only the returned job or phone string. An empty or pending job disables **Copy job #**. **Copy phone** appears only for a supplied phone with digits. Each button owns its 1.6-second feedback. Child key events and clicks leave the row selection and scroll intact. [Identity render checks](../tests/outreach-desk/granot-links.test.ts) · [In-memory clipboard checks](../tests/e2e/desk-v2.spec.ts)

The original October packet is a historical mirror. Its `REP-MONEY-AND-PRESENTATION.md` predates the corrected cancellation rule and periods. Ignore its previous week, month, all-time and potential display instructions. The recorded calendar date on a Booking is not shifted a second time. Call Leads may carry a move date. Unknown dates stay last for Move date sort.

### Commands and access loss

- [`useIntentKey` and command hooks](../components/outreach-desk/data/use-desk-commands.ts) reuse the same `Idempotency-Key` for a retry with the same serialized payload. A changed payload gets a new key. `PATCH /outreach/:id/callback` uses `plan.plan_revision` as `expected_revision`. On settlement callback and Quoted changes invalidate detail, queues and Team. Assignment uses `assignment_revision` and also invalidates rep-days. The main API decides eligibility, evidence, closure and restoration. A successful plan command can precede the evaluated projection.
- [`useRevokedRead`](../components/outreach-desk/data/use-desk-reads.ts) hides 403/404 results and discards the refused cached success for queues, Team, rep-days, rep metrics and performance. A subsequent transient failure cannot restore refused values. On a subject refusal the panel or Activity calls [`clearSubject`](../lib/query/salesOutreach.ts) and drops `lead`. [`DeskFrame`](../components/outreach-desk/views/desk-frame.tsx) calls `clearOutreachDesk` on scope loss. [Access loss tests](../tests/e2e/flows.spec.ts) · [Pool test](../tests/e2e/pool.spec.ts)
- [`useDeskLive`](../components/outreach-desk/data/use-desk-live.ts) and [`outreachInvalidationKeys`](../lib/query/salesOutreach.ts) route hints. `outreach_desk` refreshes queues, Team, performance, rep metrics and affected details. `outreach_goal` refreshes rep-days, Team and performance. `outreach_rep_metrics` refreshes money. Pool, configuration, unknown topics and full snapshots invalidate all Desk reads. The visible tab also polls every 30 seconds.


### Priority Pool

Pool is a filter in [My work](../components/outreach-desk/views/my-view.tsx) and [Team overview](../components/outreach-desk/views/team-view.tsx). The URL uses `workflow=pool`, while the queue request sends `queue_scope=pool`. Shared eligible rows include Unassigned Leads. A coordinator's Rep filter changes assigned-workload counts while shared rows remain visible. [`pool-status.tsx`](../components/outreach-desk/views/pool-status.tsx) presents `pool` status and `pool_summary`. The [Lead drawer](../components/outreach-desk/views/lead-panel.tsx) displays the assignee and actual caller, and hides Callback and Quoted controls. Server-verified capture completes the shared duty. `outreach_pool` invalidates every Desk read, and a detail 403/404 clears retained data and selection. Use the [Pool behavior guide](priority-pool.md) and [validation evidence](priority-pool-validation.md) for details, and [`estimates-freshness.tsx`](../components/automations/estimates-freshness.tsx) for the Owner Automations view of Pool refresh and historical discovery.

## Today routing and Pulse

[`parseTodayTab`, `todayTabsFor`, `LANE_QUEUES` and `legacyOwnerTodayRedirect`](../components/today/today-url.ts) determine destinations. Owner opens Pulse, Finance, Systems or Websites. Manager keeps the Operations board only. A generic Admin lands on Leads and Rep goes to the Desk. [`next.config.ts`](../next.config.ts) redirects `/daily` to `/?tab=operations` and forwards the legacy lane. For Owner the lane then selects its queue.

| Old Owner link | Destination |
| --- | --- |
| `tab=money` or `tab=team` | `/?tab=finance` or `/#sales-reps` respectively |
| `tab=operations` with `lane=lead`, `booking` or `cancellation` | `/leads`, `/bookings` or `/bookings/cancellations` |
| `lane=granot`, `sheet_sync` or `exception` on Operations | `/intakes`, `/systems?tab=sheets` or `/systems` |
| Operations without a recognized lane | `/` (Pulse) |

[`PulseTab`](../components/today/pulse-view.tsx) calls [`fetchTodaySummary`](../lib/api/todaySummary.ts) once a minute while visible and uses two Desk `useTeam` reads for current and previous goal days. [`useSidebarBadges`](../components/layout/use-sidebar-badges.ts) shows only a positive Owner **Bookings** badge. It shares `queryKeys.granotLifecycle.health()` and [`newBookingCount`](../lib/api/bookingsToFinish.ts) with Bookings to finish. [`fetchGranotLifecycleHealth`](../lib/api/granotLifecycle.ts) reads `GET /api/v1/admin/granot-lifecycle/operations/health`. Count only `open_cases` with `kind=booking` and mode `create_missing_booking` or `create_referral_booking`. Unassigned leads and update cases are excluded. [Today routing checks](../tests/today-url.test.ts) · [Navigation tests](../tests/dashboard-nav.test.ts)

### Today (Owner): Pulse · Finance · Systems · Websites

[`today-page.tsx`](../components/today/today-page.tsx) renders the role-specific header and tabs. [`pulse-model.ts`](../components/today/pulse-model.ts) owns comparison chips, rep cells and totals.

- Totals, spend, Source companies, bookings per rep and callbacks due come from the Owner-only `GET /api/v1/admin/today/summary`. The server compares yesterday at the same New York time. Callbacks due includes still-owed appointments of any age through today, with the active plan checked against its evaluated outcome. A missing comparison differs from a zero baseline. Check the section status and any refresh error before relying on a cached value.
- Bookings to finish uses the separate new-booking count above and has no comparison.
- The Outreach Desk row and Sales reps use the Desk team read for today and for yesterday (`useTeam(business_day)`): calls against each day's frozen goal with a check when met, Off / No goal / Unknown, and the footers "Yesterday N of M hit goal" and "Today A / G calls".
- Finance shows the earlier Money view until T2. Systems and Websites point to the existing pages until T3 and T4.
- Styles: [`app/styles/today.css`](../app/styles/today.css) (container queries on `.tp-root`). Mock mode serves the summary and the Granot health read ([`lib/api/todayMock.ts`](../lib/api/todayMock.ts)). The proxy refuses `/api/v1/admin/today/*` to everyone but the Owner ([`authorization.ts`](../server/auth/authorization.ts)), and so does the server.

## Today → Daily Operations

A Manager reaches [`daily-shell.tsx`](../components/daily/daily-shell.tsx) in Board or Lanes view through [Today](../components/today/today-page.tsx). Owner links resolve through [the legacy mapping](#today-routing-and-pulse).

The [dashboard shell](../components/layout/dashboard-shell.tsx) mounts one [`DailyOperationsReadProvider`](../components/daily/daily-read-provider.tsx) for the board and [milestone toast](../components/daily/milestone-toast.tsx). [`dailyOperationsReadCoordinator.ts`](../lib/dailyOperationsReadCoordinator.ts) shares a single foreground request, polls at most once a minute, backs off after failures, and clears data on access refusal. The [board BFF](../app/api/daily-operations-board/route.ts) validates the current Owner or Manager session and uses [`server/daily-operations-read.ts`](../server/daily-operations-read.ts) to sign `GET /api/v1/admin/daily-operations/board`. The [legacy live handler](../app/api/daily-operations-live/route.ts) preserves the authenticated upstream 204 for older clients. The Main API owns the versioned board snapshot, events and milestones in `src/routes/daily-operations-admin.routes.ts` in `vantage-movers-server`.

Explicit Load earlier uses `/events`. Operations supplementary reads use five-minute `/goal-summary` (Owner and Manager) and `/lead-spend-summary` (Owner), under `/api/v1/admin/daily-operations`. Owner Pulse spend uses `GET /api/v1/admin/today/summary`. See the [Daily Operations read guide](daily-operations-efficiency.md) for lifecycle and access details.

## Insights → Analytics

The default Insights experience uses [the grouped period and report flows](grouped-workspaces.md). Detailed analytics retains the earlier URL filters, Reviews, Team and Bookings views described below.

Owner and Admin open `/insights` at [`app/(dashboard)/insights/page.tsx`](../app/%28dashboard%29/insights/page.tsx). [`next.config.ts`](../next.config.ts) maps older `/analytics` links, including Geography and Text to booked to Sources, and Receiver Agents to Team. [`lib/insights/url.ts`](../lib/insights/url.ts) owns the tab, Sources basis and compare selection, and delegates period, comparison dates and source filters to [`lib/api/insights.ts`](../lib/api/insights.ts).

[`analytics-page.tsx`](../components/insights/analytics/analytics-page.tsx) fetches `GET /api/v1/admin/insights/analytics` through `/api/proxy`. It supplies Overview, Sources, Team, and Bookings & cancellations. [`reviews-tab.tsx`](../components/insights/analytics/reviews-tab.tsx) reads the separate `/api/v1/admin/insights/reviews` endpoint. The same client module also serves the Owner-only [Desk lead-cost card](../components/outreach-desk/views/lead-cost-card.tsx) through `/api/v1/admin/insights/allocation-cost`. `vantage-movers-server/src/routes/insights-admin.routes.ts` and `src/services/insights/` own authorization and report calculations. Admin's chart, table and formatting helpers live in [`lib/insights/`](../lib/insights/).

## Offline verification

### Desk DTO fixtures

The [Admin fixture set](../tests/outreach-desk/fixtures/server) includes compatibility cases. [`salesOutreach.test.ts`](../lib/api/salesOutreach.test.ts) round-trips the local JSON examples with the Admin schemas. To check a server change, also compare the [current API examples](https://github.com/jbell-rusty-vantage/vantage-movers-server/tree/main/src/services/salesOutreach/testSupport/dto-examples), including `commands/`. Use `READ_RULES` or `COMMAND_RULES` by file prefix. Check that request bodies parse, response data survives unchanged and no unknown-enum report fires.

At [Admin 292e07c](https://github.com/jbell-rusty-vantage/vantage-admin/actions/runs/50282194892) and [API 033504e6](https://github.com/jbell-rusty-vantage/vantage-movers-server/actions/runs/50280880081), all 51 API examples and 12 included command bodies passed. Six local examples differ. Four capabilities files omit `queue_scope` and `outreach_pool`. Two subject details omit `granot_link_available: false`. Admin also has `queue.rep.pool.json` and `outreach.rep.pool.json`. The historical October packet has its own manifest. Use the runtime schemas and the [current binder rules](#booked-binder-priority-and-copying) for Desk changes.

### Focused commands

Run these focused checks from the Admin repo with dependencies installed. They use fixtures, request stubs and pure helpers.

```powershell
node --import tsx --test tests/outreach-desk/desk-url.test.ts tests/outreach-desk/pool.test.ts tests/pool-automations-freshness.test.ts server/auth/outreachDeskAccess.test.ts
node --import tsx --test tests/daily-read-access.test.ts lib/dailyOperationsReadCoordinator.test.ts server/daily-operations-read.test.ts
node --import tsx --test tests/today-render.test.ts tests/today-url.test.ts tests/dashboard-nav.test.ts
node --import tsx --test lib/insights/url.test.ts lib/insights/bookings.test.ts
```
