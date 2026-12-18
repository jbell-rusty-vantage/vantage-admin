# Outreach Desk rep performance

The [current Desk map](../outreach-and-reporting-code-map.md#desk-v2--december-18-2026) covers the Performance view and role boundaries. The October evidence below predates Desk V2.

The [main API service](https://github.com/jbell-rusty-vantage/vantage-movers-server/blob/main/docs/knowledge/services/sales-outreach-desk.md#rep-performance--october-16-2026) owns counts, historical responsibility, completion rates and ranks. The following original delivery documents are archived.

- [Specification and approved interview decisions](https://github.com/jbell-rusty-vantage/vantage-movers-server/blob/a14e45118f66ee46e94bf94bb25432dc8b3db64a/docs/outreach-performance/SPECIFICATION.md)
- [Codebase exploration and proposed architecture](https://github.com/jbell-rusty-vantage/vantage-movers-server/blob/a14e45118f66ee46e94bf94bb25432dc8b3db64a/docs/outreach-performance/EXPLORATION.md)
- [Implementation and operating instructions](https://github.com/jbell-rusty-vantage/vantage-movers-server/blob/a14e45118f66ee46e94bf94bb25432dc8b3db64a/docs/outreach-performance/IMPLEMENTATION.md)

Owner and Manager open `/outreach-desk?view=team&section=performance`. Only Owner mounts the independent lead-cost card. Manager sessions must never request `/insights/allocation-cost` or full Desk configuration.

## Current Admin implementation

[`RepPerformance`](../../components/outreach-desk/views/rep-performance.tsx) renders in the Performance section of [Team](../../components/outreach-desk/views/team-view.tsx). Local report week/channel state does not alter queue filters. The current week follows New York rollover; historical selection remains fixed. Calls and Texts use the server's independent ranks, counts and fractional completion rate; future days, null volume, pending facts and provisional rankings remain explicit. Each Rep carries seven daily rows in the same response, with keyboard tabs and native disclosure buttons; past weeks omit Today.

Transport: `lib/api/salesOutreach.ts` mirrors the performance DTO and path; `usePerformance` polls the selected week through the existing Desk read lifecycle. `outreachKeys.performanceAll()` invalidates every cached historical week on call-goal and Desk evidence hints. The Manager proxy permits only exact `GET /performance`; Rep and generic Admin receive no access.

Verification: `tests/outreach-desk/performance.test.ts` checks calendar/DST boundaries, server counts/rates, null versus zero, seven-date disclosure, independent week cache and historical invalidation. Existing proxy tests include Manager-only performance reads plus wrong-method/trailing-path refusal. No additional environment variables are required.

## October browser acceptance evidence

`tests/e2e/performance.spec.ts` passes against the existing local mock Desk with a real local Manager session and intercepted synthetic performance responses. It verifies channel-specific ranks, daily expansion retained on tab/week changes, keyboard tab focus, current/historical week navigation, disabled future navigation, and 390px containment with horizontal table scrolling. Six screenshots in [`evidence/`](evidence/) capture desktop Calls, Texts and history plus narrow Calls, Texts and the table scrolled right. The full expanded card was visually inspected at desktop and narrow widths. No UI defects were found.

The Admin schema also parsed an actual `composeTeamPerformance` output from the server implementation (one Rep, seven dates, null source coverage) successfully. These are synthetic/local acceptance checks, not a production data reconciliation.
