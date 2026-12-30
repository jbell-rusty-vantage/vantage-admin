<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Find the implementation

- Start at [the Admin implementation map](docs/implementation-map.md). It links page URLs to components, browser API helpers, server handlers, upstream services and focused checks.
- [Today role redirects, Pulse reads and the Bookings badge](docs/outreach-and-reporting-code-map.md#today-routing-and-pulse) · [7b records and Connect](docs/lead-operations-code-map.md#rows-cards-and-record-actions) · [7c login, assets and record filters](docs/implementation-map.md#sign-in-and-dashboard-visuals).
- **Booking intake (To finish, Book lead, no-lead and Referral bookings, Conflicts):** start with the server's `docs/knowledge/lead-lifecycle/booking-intake.md`, which says how a booking gets in and what is waiting on whom. The screens are in [Booking intake in Admin](docs/lead-operations-code-map.md#booking-intake-in-admin).
- [Form–Call siblings in booking intake](docs/lead-operations-code-map.md#reconciliation-and-granot): the "Original Form · same customer" card, the required No-lead customer name, Move to the original Form and the lead-record pair box. Rules live in the server's `docs/knowledge/lead-lifecycle/form-call-siblings.md`.
- **The Owner's booking workbook** ("Booked Deal Form (Responses)": Booked Deals, QA Deals, Auto Deals, Refunds) is his hand-made source of truth for sales and refunds, separate from Master Booked. The server compares a copy of it with Vantage and Granot once a day; the differences are on Bookings → Conflicts. Copies, tabs and the cross-check method: the server's `docs/knowledge/lead-lifecycle/owner-booking-workbook.md`. The Owner rarely gives requirements; jbell acts as Owner.
- [Desk v2](docs/outreach-and-reporting-code-map.md#desk-v2--december-18-2026) covers role-scoped performance and configuration, [queue scrolling and work filters](docs/outreach-and-reporting-code-map.md#queue-scrolling-and-work-filters) and [booked binder, priority and copying](docs/outreach-and-reporting-code-map.md#booked-binder-priority-and-copying). Check [command retries and access loss](docs/outreach-and-reporting-code-map.md#commands-and-access-loss) before changing data handling.
- Use [the environment inventory](docs/knowledge/environment.md) for setting names and [the README](README.md) for setup and test commands.
- **Business words and Owner rules:** the main server's [glossary](https://github.com/jbell-rusty-vantage/vantage-movers-server/blob/main/docs/operations/shared-glossary.md) and [Owner rules](https://github.com/jbell-rusty-vantage/vantage-movers-server/blob/main/docs/operations/owner-directives.md).
- Admin owns pages and its session store. Read the matching upstream contract before changing a proxy DTO or moving business rules into the UI.
- Follow the [rules for changing Admin](.cursor/rules/project-organization.mdc), and [the Job Number timeline rule](.cursor/rules/job-number-timeline.mdc) for timeline work.
- Run the dashboard with fictional data and no main API: [local mock mode](docs/implementation-map.md#local-mock-mode).

## Rules every change needs

- **New `public/` file:** add its exact path to `PUBLIC_ASSET_PATHS` in [`server/auth/routeGuard.ts`](server/auth/routeGuard.ts). Otherwise `server/auth/routeGuard.test.ts` fails ("exactly the public/ folder") and the role guard redirects Reps and Managers away from the file.
- **New field on an upstream error body (for example a 409's `existing_booking_id`):** the proxy forwards only listed fields. Add it in `server/vantage-api/response.ts`, `server/vantage-api/errors.ts` and `app/api/proxy/[...path]/route.ts`, then read it in the browser client. See [the lead operations map](docs/lead-operations-code-map.md#request-and-role-boundaries).
- **Styles** go in `app/styles/<area>.css`, imported from `app/globals.css`. Keep Desk rules in its scoped [stylesheet](components/outreach-desk/styles/outreach-desk.css). Flag shell-level changes to `app/crm.css`, `app/globals.css` imports, `components/layout/*` or `components/ui/crm/primitives.tsx` at merge.
- **The dashboard scrolls inside `main.crm-scroll`** (`#dashboard-main`), not the window. Measure overflow and restore scroll there. The separate `/outreach-desk` route owns its own viewport, list and detail scrollers.
- **Render tests** use `renderToStaticMarkup` (see `tests/leads-row.test.ts`). Lint the files you touch with `--max-warnings 0`; older files carry a known lint baseline.

## Quality checkpoints

This repository opts in through `.quality.config.json`. After a Claude Code, Cursor or Codex turn ends, the shared server tooling triages the changes and may auto-apply clean-code and documentation edits. It never stages or commits.
- Tooling and playbook: `../vantage-movers-server/docs/quality-checkpoints.md` in this workspace.
- If a prompt carries a "Quality worker … applied edits" notice, re-read those files before editing them.
- If `AGENT_QUALITY_CHILD=1`, you are inside the checkpoint: follow the stage prompt and never start another worker.
