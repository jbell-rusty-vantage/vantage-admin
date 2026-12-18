"use client";

import { useQuery } from "@tanstack/react-query";
import { useDashboardRole } from "@/components/layout/dashboard-role-context";
import { fetchRegistryOverview } from "@/lib/api/operationsRegistry";
import { registryRequestJson } from "@/lib/api/registryRequest";
import { queryKeys } from "@/lib/query/keys";
import { Entry, Panel, Stamp } from "../workspaces/shared";
import { useNeedsYou } from "./lead-sources/use-needs-you";

export function RegistryOverview() {
  const owner = useDashboardRole() === "owner";
  const q = useQuery({ queryKey: queryKeys.operationsRegistry.overview(), queryFn: fetchRegistryOverview, retry: false });
  const pending = useQuery({
    queryKey: ["retirement-count"],
    queryFn: async () => (await registryRequestJson<{total:number}>("api/v1/admin/booking-lead-reconciliations/pending-count")).total,
    enabled: owner,
    retry: false,
  });
  const c = q.data?.counts;
  return (
    <div className="ws-stack">
      <Panel title="Registry" action={<Stamp iso={q.data?.generated_at} />}>
        {q.isPending && <p role="status">Loading registry…</p>}
        {q.isError && <p role="alert">Registry unavailable. {c && "Showing previous counts."}</p>}
        <Entry
          title="Lead sources"
          href="/setup/lead-sources"
          detail="Companies, form and call feeds, shared logos"
          action={c && c.source_companies_active + " active"}
        />
        <Entry
          title="Lead costs"
          href="/setup/lead-costs"
          detail="Effective dates and corrections"
          action={c && c.source_granularities_active + " feeds"}
        />
        <Entry
          title="Agents"
          href="/setup/people"
          detail="Portraits, roles and account matching"
          action={c && c.agents_active + " active"}
        />
        <Entry title="Merchants" href="/setup/merchants" action={c && c.merchants_active + " active"} />
        <Entry title="Moving carriers" href="/setup/carriers" />
      </Panel>
      <Panel title="Matching and access">
        <Entry title="Granot matching" href="/setup/lead-sources?view=granot" detail="Match incoming names to feeds" />
        <Entry
          title="RingCentral"
          href="/setup/lead-sources?view=numbers"
          detail="Verify inbound numbers and check filing"
          action={c && c.ringcentral_routes_active + " active"}
        />
        {owner && <Entry title="Outreach access" href="/setup/people" detail="Manage dashboard logins and linked agents" />}
      </Panel>
      <RegistryIssues />
      {owner && (
        <small>
          Pending booking cases retained for follow-up · {pending.isPending ? "Checking…" : (pending.data ?? "Count unavailable")}
        </small>
      )}
    </div>
  );
}

export function RegistryIssues() {
  const issues = useNeedsYou();
  return (
    <Panel title="Needs attention">
      {issues.pending ? (
        <p role="status">Checking feeds and numbers…</p>
      ) : issues.partial ? (
        <p role="alert">Some registry checks are unavailable. Available findings are shown.</p>
      ) : !issues.count ? (
        <p>No outstanding feed or number issues.</p>
      ) : null}
      {issues.items.map((item) => (
        <Entry
          key={item.key}
          title={item.kind === "number_not_filing" ? "RingCentral verification" : "Feed setup"}
          href={item.href}
          detail={item.text}
          action="Review"
        />
      ))}
      {issues.checked && <Stamp iso={issues.checked} />}
    </Panel>
  );
}
