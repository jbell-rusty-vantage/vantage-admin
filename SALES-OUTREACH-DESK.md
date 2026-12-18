# Sales Outreach Desk

**Desk V2 on main.** Start with the [Admin implementation map](docs/implementation-map.md) and [Desk workflow map](docs/outreach-and-reporting-code-map.md#desk-v2--december-18-2026). They cover roles, short screens, work state, booked binder, priority and clipboard actions, subject authorization and the current [local browser setup](docs/implementation-map.md#local-mock-mode). The [main API implementation map](https://github.com/jbell-rusty-vantage/vantage-movers-server/blob/main/docs/operations/implementation-map.md#today-callbacks-and-outreach-desk) covers callback evidence and Pool boundaries.

## Historical build packet

The following instructions record the October build. They do not authorize a deployment, enrollment, branch change or live command. The mirrored `REP-MONEY-AND-PRESENTATION.md` predates the latest binder terms. Follow [current booked binder and contact rules](docs/outreach-and-reporting-code-map.md#booked-binder-priority-and-copying) and the [Priority Pool guide](docs/priority-pool.md).

**Building it (October 4, 2026, post-slimming):** start with the [implementation plan](docs/sales-outreach-desk/IMPLEMENTATION-PLAN.md) and your team brief ([server](docs/sales-outreach-desk/workspace/SERVER-TEAM.md) / [admin](docs/sales-outreach-desk/workspace/ADMIN-TEAM.md)). RingCentral capture design: [RINGCENTRAL-CAPTURE.md](docs/sales-outreach-desk/RINGCENTRAL-CAPTURE.md). Admin route: `/outreach-desk`. Branch: `feat/outreach-desk`.

The business-policy specification is finalized October 3, 2026. Start with the [agent packet](docs/sales-outreach-desk/README.md) and [final specification](docs/sales-outreach-desk/SPECIFICATION.md). The [policy review](docs/sales-outreach-desk/FINAL-POLICY-REVIEW.md), [original Owner message/screenshots](docs/sales-outreach-desk/OWNER-REQUEST.md), [manual seeding/start runbook](docs/sales-outreach-desk/MANUAL-START.md) and [October 4 end-to-end checklist](docs/sales-outreach-desk/END-TO-END-RUN.md) are included locally.

Outreach is deterministic with no LLM analysis/transcription/summaries/AI suggestions; MCP remains separate. Approved policy and launch design do not establish runtime acceptance or activate controls. See [approval record](docs/sales-outreach-desk/POLICY-APPROVAL.json) and [validation report](docs/sales-outreach-desk/VALIDATION-REPORT.md). Operational controls use persisted audited/versioned/reloadable Mongo configuration, not deployment flags.
