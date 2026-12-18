# Systems, Setup and Insights

## Access and data flow

| Workspace | Browser entry | Upstream |
| --- | --- | --- |
| Systems | [Overview and routes](../components/systems/systems-page.tsx) | Owner. Main Systems capacity, location, registry, Granot and redacted Sheet Sync reads, plus signed Operations diagnostics. |
| Sheets | [Job list](../components/sheet-queue/sheet-queue-page.tsx) and [live fields](../components/records/field-proof.tsx) | Admin keeps /bookings/sheet-queue. Owner follows the same link into /systems?tab=sheets. Waiting includes jobs classified as stuck. A stuck job has been processing for over 15 minutes. |
| Setup | [Registry](../components/setup/registry-overview.tsx), [images](../components/setup/identity.tsx) and [pricing](../components/setup/transportation-pricing-section.tsx) | Admin has the existing restricted Registry reads. Owner edits, connection checks, pending-case inventory, access and signed Operations pricing stay role gated. |
| Insights | [Window and website metrics](../components/insights/window.tsx) | Signed Owner and Admin use main /admin/insights/window and /websites. Sales can compare Owner Pulse activity at the same daily cutoff. Detailed analytics retains the previous custom filters and deep links. |
| Reports | [Create and preview](../components/insights/create-report.tsx), [render](../server/insights/report.ts) and [delivery](../server/insights/delivery.ts) | Owner creates a frozen record on the main API. The [Admin handler](<../app/api/insights/reports/[id]/route.ts>) fetches the authorized snapshot and regenerates two pages. A POST accepts a recipient ID, resolves the current active account and allows only an Owner or Manager. |

Manager keeps Today and Desk. Rep keeps Desk. Admin has no Systems overview and cannot verify workbook fields. Website Studio and Outreach Desk keep their own routes. Today retains its separate Systems and Websites summaries.

## Verification and migration

The worker receipt proves job state. A saved position can move. Choose Verify fields to find current rows by Mongo ID and compare linked fields. The result shows a time and separate tab verdicts. See the [record map](lead-operations-code-map.md). Source-company evidence is separate. Clearing a selection does not erase evidence. A save, record invalidation or session identity change clears it. Retired or missing job IDs cannot confirm a write.

The employee form shows a closed state and the old workbench is unmounted. Owner Connect remains on eligible booking records and old attach links. Before retiring services, inventory options and submission handlers, reconciliation jobs, remaining callers, pending cases and locks, shared lead matching, historical origins and rollback. No stored records are removed by the UI migration.

## Configuration and release

Deploy the main API contracts first. Operations is unchanged. Match the main server signing settings to Admin and configure the Vercel metrics integrations listed in the main server's grouped workspace guide. The server stores one private thumbnail per entity in the same transaction as its reference and audit entry. No separate storage credential is needed. A failed image save preserves the draft. Browser thumbnails are JPEGs bounded to 160 by 160. An agent must be active. Each source company has one choice across its feeds.

Admin uses server-only `INSIGHTS_RESEND_API_KEY` and `INSIGHTS_REPORT_FROM` for authorized report delivery. Configure a verified sender. The renderer uses pdf-lib and embedded standard fonts. Missing email configuration disables delivery at the handler. A retry uses the same report and recipient key. Sending expires 23 hours after observation to stay inside [Resend's idempotency window](https://resend.com/docs/dashboard/emails/idempotency-keys). Acceptance confirms submission to the provider. It cannot prove inbox placement. Preview and download do not require an email provider.

Run `node --import tsx --test tests/linked-fields.test.ts tests/insights-report.test.ts tests/transportation-pricing.test.ts` and the [browser suite](../tests/e2e/grouped.spec.ts) in [local mock mode](implementation-map.md#local-mock-mode). Browser fixtures intercept the new endpoints. Keep the upstream target on loopback. Roll back Admin first, then upstream code, retaining the additive audit, image-reference and frozen-report data. Do not submit live changes for smoke testing.
