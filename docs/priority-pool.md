# Priority Pool in Admin

The main API owns admission, eligibility, daily duties and call verification. See the [current server contract](https://github.com/jbell-rusty-vantage/vantage-movers-server/blob/main/docs/knowledge/services/sales-outreach-desk.md#priority-pool-amendment--october-14-2026), [original approval](https://github.com/jbell-rusty-vantage/vantage-movers-server/blob/a14e45118f66ee46e94bf94bb25432dc8b3db64a/docs/rep-desk-and-pool/POOL-APPROVAL-2026-10-14.md) and [Admin read and command map](outreach-and-reporting-code-map.md#priority-pool).

My work and Work queue offer All, New, Quoted, Other and Shared pool. Team overview includes the same choices in Needs attention. Its Shared pool shortcut clears local restrictions and opens all active shared duties. Pool sends `GET /sales-outreach/queue?queue_scope=pool`; the existing production database `scope` is unchanged. The server returns every currently eligible shared Pool Lead regardless of receiver. Coordinator Rep filters select assigned-workload counts without narrowing the shared rows. Other sends `workflow=other`, excluding New, Quoted and Pool. Ordinary private assignment scope stays unchanged.

Queue rows and detail mirror the strict optional `pool` DTO: New York business date, server state, due time, completion time, actual caller and canonical completion event ID. Assignment stays visible, including Unassigned. The optional `pool_summary` reports shared team due/completed, assigned due/fulfilled and actual Pool outbound separately. No client command completes a duty. Pool detail hides callback and Quoted controls; Owner/Manager assignment keeps its original authority. Shared read entitlement grants no general Lead editing or financial allocation.

[`LeadIdentity`](../components/outreach-desk/views/lead-identity.tsx) uses only the priority, job and phone returned for the row or detail. Pool membership never supplies a fallback code. A qualifying outbound attempt or answered inbound call can complete the shared duty. Only qualifying outbound attempts earn outbound credit. Private appointment explanations do not belong in the shared UI. Use [`PoolStatus`](../components/outreach-desk/views/pool-status.tsx) for shared work.

`outreach_pool` live hints invalidate every Desk read. Reconnect and 30-second foreground resnapshots recover missed hints; detail 403/404 clears cached rows and selection, and a revoked queue never displays retained rows. Queue filter changes do not display the previous filter's rows while the new scope loads.

Automations mirrors optional `pool_lanes.refresh` and `.discovery` freshness beneath the unchanged ALL status. Each displays last complete scope, collection/processing counts, failures and warnings, with oldest uncovered range, held rows and lag when supplied. Missing or incomplete collections never appear as fresh complete inventory.

Run [Pool render and contract checks](../tests/outreach-desk/pool.test.ts), [freshness checks](../tests/pool-automations-freshness.test.ts), [authorization tests](../server/auth/outreachDeskAccess.test.ts) and [the synthetic browser scenario](../tests/e2e/pool.spec.ts). Activation and enrollment are separate server operations.

Executed checks and browser proof: [priority-pool-validation.md](priority-pool-validation.md).
