# Vantage Admin

The Next.js dashboard for Leads, Bookings, Cancellations, Outreach, reporting, and Owner setup. Start at the [implementation map](docs/implementation-map.md) to trace a page or action to its component, browser client, server handler and upstream service.

See [sign-in and dashboard visuals](docs/implementation-map.md#sign-in-and-dashboard-visuals) for the shared icon registry, local Studio marks, filter controls and browser checks.

## Local development

Use Node 24 and pnpm 10.13.1, matching CI. Copy the example configuration to `.env.local` and supply your local Admin auth database, app secrets and upstream URLs. Use an isolated upstream for testing mutations. See the [environment inventory](docs/knowledge/environment.md).

```powershell
pnpm install --frozen-lockfile
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
pnpm dev
```

The dashboard opens at [http://localhost:3000](http://localhost:3000). The local-only account seed command is documented under [Seed script](docs/knowledge/environment.md#seed-script).

## Verification

```powershell
pnpm typecheck
pnpm test
```

The offline Node test suite covers `lib/`, `server/` and `tests/`. The [implementation map](docs/implementation-map.md) links focused commands for each workflow. For browser checks, [Playwright config](playwright.config.ts) and the [local test setup](tests/e2e/global-setup.ts) define the local auth database, mocks and test server. Review those prerequisites before running `pnpm test:e2e`.

Production CI runs typecheck and the offline suite before deploy. Preview and Production are configured separately. [Production workflow](.github/workflows/vercel-admin-production.yml) · [Preview workflow](.github/workflows/vercel-admin-preview.yml)
