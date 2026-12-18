"use client";

import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { registryRequestJson } from "@/lib/api/registryRequest";
import { Panel, Product } from "../workspaces/shared";

type Range = { start: string; end_exclusive: string; since: string; cutoff: string; partial: boolean };
type WebsitesData = {
  range: Range;
  rows: {
    site: string;
    visits: number | null;
    pageviews: number | null;
    forms: number | null;
    lcp_ms: number | null;
    speed_url: string;
  }[];
};
const pct = (n: number, base: number) => (base ? ((n / base) * 100).toFixed(1) + "%" : "—");
const period = (r:Range) => {
  const dates = new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
  const label=dates.formatRange(new Date(r.start),new Date(Date.parse(r.end_exclusive)-86400000));
  return label + (r.partial ? " through "+new Date(r.cutoff).toLocaleTimeString("en-US",{timeZone:"America/New_York",hour:"numeric",minute:"2-digit"})+" ET":" · complete");
};
const paramsFor = (unit: string, date: string) => new URLSearchParams({ unit, ...(date ? { date } : {}) }).toString();

function Table({ heads, rows }: { heads: string[]; rows: ReactNode[][] }) {
  if (!rows.length) return <p>No activity for this period.</p>;
  return (
    <div className="ws-scroll" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c ?? "Unavailable"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Websites({ unit = "day", date = "" }: { unit?: string; date?: string }) {
  const query = paramsFor(unit, date);
  const q = useQuery({
    queryKey: ["website-metrics", query],
    queryFn: () => registryRequestJson<WebsitesData>("api/v1/admin/insights/websites?" + query),
    retry: false,
  });
  return (
    <Panel
      title={
        <>
          <Product name="vercel" /> Website analytics
        </>
      }
      action={
        <button className="crm-link" onClick={() => void q.refetch()} disabled={q.isFetching}>
          Refresh
        </button>
      }
    >
      {q.isPending && <p>Loading website metrics…</p>}
      {q.isError && <p role="alert">Website readings unavailable. {q.data && "Showing the last reading."}</p>}
      {q.data && (
        <>
          <small>{period(q.data.range)}</small>
          <Table
            heads={["Property", "Visits", "Page views", "Forms", "Forms / visits", "LCP · p75", "Speed"]}
            rows={q.data.rows.map((r) => [
              r.site,
              r.visits,
              r.pageviews,
              r.forms,
              r.forms != null && r.visits != null ? pct(r.forms, r.visits) : null,
              r.lcp_ms == null ? null : (r.lcp_ms / 1000).toFixed(2) + " s",
              <a key="speed" className="crm-link" href={r.speed_url} rel="noreferrer" target="_blank">
                Speed Insights
              </a>,
            ])}
          />
          <small>
            Visits use Vercel visitors. Forms count internal submissions by site. Speed uses the 75th percentile of Largest
            Contentful Paint when available.
          </small>
        </>
      )}
    </Panel>
  );
}
