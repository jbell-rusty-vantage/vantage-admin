# Daily Operations read view

The Manager’s Operations board and the shell milestone toast share one `DailyOperationsReadProvider` per authorized tab. It reads `/api/daily-operations-board` at most once per minute while visible and online, aborts hidden/unmounted requests, and backs off 60/120/300 seconds after failure. No Daily Operations EventSource remains in new bundles. Core Outreach transport and its working cadence stay unchanged.

The BFF checks the active session and token version on every request, permits Owner/Manager only, signs the exact server path, propagates cancellation, and uses private no-store responses. The legacy live BFF forwards authenticated HTTP 204 without fabricating a missing-body error, allowing native old EventSources to stop. Already-loaded old toast code can still retry until that tab reloads.

The board consumes schema version 2 from `GET /api/v1/admin/daily-operations/board`: day, timezone, revision, generated_at, freshness, poll_after_ms, snapshot, events and milestones. Counters are replaced from the authoritative snapshot; event touches never increment them again. Last-good data and its generation time survive transient failures, but session refusals clear the visible board and supplementary cards. Bounded history remains available through explicit Load earlier actions; there is no automatic per-lane fetch fan-out.

Milestones establish a baseline on first load, toast unique new facts once per browser session, and ignore notifications older than fifteen minutes. The core provider feeds both board and toast. Board supplements use the five-minute `/goal-summary` and Owner-only `/lead-spend-summary`. Manager routes allow the board and goals without granting spend or writes.

[Owner Pulse](outreach-and-reporting-code-map.md#today-routing-and-pulse) uses the separate `GET /api/v1/admin/today/summary` for spend and totals and Desk Team reads for rep goals. It does not consume the board’s spend summary. Owner `/daily` links resolve through the legacy Today redirect. See the [main API service](https://github.com/jbell-rusty-vantage/vantage-movers-server/blob/main/docs/knowledge/services/daily-operations.md) for the two independent caches.

[Offline checks](outreach-and-reporting-code-map.md#offline-verification) cover the visibility adapter, shared requests, cancellation, backoff, revocation, replacement snapshots and signed BFF access. Run `pnpm typecheck`, `pnpm test` and ESLint on touched files. Production builds run in CI.
