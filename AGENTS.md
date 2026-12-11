<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Find the implementation

- Start at [the Admin implementation map](docs/implementation-map.md). It links page URLs to components, browser API helpers, server handlers, upstream services and focused checks.
- Use [the environment inventory](docs/knowledge/environment.md) for setting names and [the README](README.md) for setup and test commands.
- Admin owns pages and its session store. Read the matching upstream contract before changing a proxy DTO or moving business rules into the UI.
- Use [project organization](.cursor/rules/project-organization.mdc) for component conventions and [the Job Number timeline rule](.cursor/rules/job-number-timeline.mdc) for timeline work.

## Quality checkpoints

This repository opts in through `.quality.config.json`. After a Claude Code, Cursor or Codex turn ends, the shared server tooling triages the changes and may auto-apply clean-code and documentation edits. It never stages or commits.
- Tooling and playbook: `../vantage-movers-server/docs/quality-checkpoints.md` in this workspace.
- If a prompt carries a "Quality worker … applied edits" notice, re-read those files before editing them.
- If `AGENT_QUALITY_CHILD=1`, you are inside the checkpoint: follow the stage prompt and never start another worker.
