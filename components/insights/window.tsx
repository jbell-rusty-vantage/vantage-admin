"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { PageHeader } from "@/components/ui/crm";
import { formatMoney } from "@/components/ui/crm/format";
import { registryRequestJson } from "@/lib/api/registryRequest";
import { Panel, Entry, Product, Stamp, WorkspaceTabs } from "../workspaces/shared";
import { useDashboardRole } from "../layout/dashboard-role-context";
import { CreateReport } from "./create-report";
import { IdentityLabel } from "../setup/identity";
import { AnalyticsPage } from "./analytics/analytics-page";

const tabs = { overview: "Overview", sales: "Sales", reps: "Reps", texts: "Texts", sources: "Sources", websites: "Websites" };
const metrics = { leads: "Leads", bookings: "Bookings", cancellations: "Cancellations", net: "Net bookings" };
type Metric = keyof typeof metrics;
type Range = { start: string; end_exclusive: string; since: string; cutoff: string; partial: boolean };
type Summary = {
  range: Range;
  coverage: string;
  totals: Record<Metric, number> & {
    badCalls: number;
    binder: number;
    deposits: number;
    refunds: number | null;
    spend: number;
    unpriced: number;
    eligible: number;
    converted: number;
    conversion: number | null;
  };
  series: (Record<Metric, number> & { day: string })[];
  sources: {
    name: string;
    slug: string;
    id: string | null;
    leads: number;
    converted: number;
    spend: number;
    unpriced: number;
    bookings: number;
    cancellations: number;
  }[];
  reps: { id: string; name: string; bookings: number; binder: number }[];
  texts: { sent: number; failed: number; skipped: number; deferred: number } | null;
};
export type WindowData = {
  pulse?: Record<"leads" | "bookings" | "cancellations" | "texts", number> | null;
  revision: string;
  unit: string;
  previous: string;
  next: string | null;
  observed: string;
  current: Summary;
  prior: Summary;
};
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
const money = (n: number | null) => (n == null ? "Unavailable" : formatMoney(n, { cents: true }));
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

function Overview({ data, href }: { data: WindowData; href: (tab: string) => string }) {
  const [metric, set] = useState<Metric>("leads");
  const { current: a, prior: b } = data;
  const t = a.totals;
  const baseline = b.coverage === "full";
  const top = [...a.reps].sort((x, y) => y.bookings - x.bookings || y.binder - x.binder)[0];
  const values=[...a.series,...(baseline?b.series:[])].map(p=>p[metric]);
  const hi=Math.max(0,...values),lo=Math.min(0,...values);
  const span=hi-lo||1;
  const [selected,choose]=useState<number|null>(null);
  const i=selected!=null && a.series[selected]?selected:Math.max(0,a.series.length-1);
  const active=a.series[i];
  return (
    <>
      <div className="ws-kpis">
        {(Object.keys(metrics) as Metric[]).map((k) => {
          const n = t[k],
            p = b.totals[k];
          return (
            <button key={k} type="button" className="crm-card" aria-pressed={k === metric} onClick={() => set(k)}>
              {metrics[k]}
              <strong>{n.toLocaleString("en-US")}</strong>
              <small>
                {!baseline
                  ? "Baseline incomplete"
                  : (p ? (((n - p) / Math.abs(p)) * 100).toFixed(1) + "%" : n ? "From zero" : "No change") + " · vs " + p}
              </small>
            </button>
          );
        })}
      </div>
      <Panel title={metrics[metric]} action={<small className="ws-key"><b/> Selected <b/> Previous</small>}>
        <div className="ws-chart" role="group" aria-label={metrics[metric]+" by period"}>
          <i className="ws-zero" style={{bottom:(-100*lo/span)+"%"}}/>
          {a.series.map((v, i) => {
            const old = baseline ? b.series[i]?.[metric] : undefined;
            const label = v.day + " · " + v[metric] + " vs " + (old ?? "—");
            return (
              <button type="button" key={v.day} title={label} aria-label={label} aria-pressed={i===selected} onClick={()=>choose(i)}>
                {[v[metric], old].map((n, j) => (
                  <span key={j} style={{height: (100 * Math.abs(n ?? 0)) / span + "%", bottom: (100 * (Math.min(0,n??0)-lo)) / span + "%"}} data-negative={Number(n) < 0} />
                ))}
              </button>
            );
          })}
        </div>
        <div className="ws-tools"><small>{a.series[0]?.day}</small><small>{a.series.at(-1)?.day}</small></div>
        {active && <small aria-live="polite">{active.day} · {active[metric]} selected · {baseline ? b.series[i]?.[metric] ?? "—" : "—"} previous</small>}
        <details>
          <summary>View chart values</summary>
          <Table
            heads={[data.unit === "day" ? "Hour (ET)" : data.unit === "year" ? "Month" : "Date", "Selected", "Previous"]}
            rows={a.series.map((v, i) => [v.day, v[metric], baseline ? b.series[i]?.[metric] : null])}
          />
        </details>
      </Panel>
      <div className="ws-grid">
        <Panel title="Sales and team">
          <Entry title="Deposits" href={href("sales")} detail={money(t.refunds) + " refunded"} action={money(t.deposits)} />
          <Entry
            title="Top rep"
            href={href("reps")}
            detail={top?.name ?? "No bookings"}
            action={top && top.bookings + " bookings"}
          />
          <Entry title="Texts sent" href={href("texts")} action={String(a.texts?.sent ?? "Unavailable")} />
        </Panel>
        <Panel title="Acquisition">
          <Entry
            title="Lead spend"
            href={href("sources")}
            detail={t.unpriced + " unpriced or unmapped"}
            action={money(t.spend)}
          />
          <Entry
            title="Conversion"
            href={href("sources")}
            detail={t.converted + " of " + t.eligible + " eligible leads"}
            action={pct(t.converted, t.eligible)}
          />
          <Entry title="Website visits" href={href("websites")} action="View traffic" />
        </Panel>
      </div>
      <section className="ws-muted" aria-label="Bad Call Leads">
        <h3>Bad Call Leads</h3>
        {t.badCalls} · Excluded from spend and conversion
      </section>
    </>
  );
}

function Breakdown({ tab, data }: { tab: string; data: WindowData }) {
  const { current: a, prior: b } = data;
  if (tab === "reps")
    return (
      <Panel title="Sales reps">
        <Table
          heads={["Agent", "Bookings", "Allocated binder"]}
          rows={a.reps.map((r) => [
            <IdentityLabel key={r.id} kind="agent" id={r.id} name={r.name} />,
            r.bookings,
            money(r.binder),
          ])}
        />
        <small>Split bookings count for each rep. Each receives their allocated binder.</small>
      </Panel>
    );
  if (tab === "sources")
    return (
      <Panel title="Lead sources">
        <Table
          heads={["Company", "Eligible", "Converted", "Conversion", "Spend", "Unpriced", "Booked", "Cancelled"]}
          rows={a.sources.map((r) => [
            <IdentityLabel key={r.slug} kind="source_company" id={r.slug} name={r.name} />,
            r.leads,
            r.converted,
            pct(r.converted, r.leads),
            money(r.spend),
            r.unpriced,
            r.bookings,
            r.cancellations,
          ])}
        />
        <small>
          Conversion follows eligible leads received in this period through its cutoff. Spend uses each feed’s effective rate on
          receipt. Unpriced and unmapped leads are excluded from cost.
        </small>
      </Panel>
    );
  if (tab === "texts")
    return (
      <Panel title="Text activity">
        <Table
          heads={["Event", "Selected", "Previous"]}
          rows={(["sent", "failed", "skipped", "deferred"] as const).map((k) => [k, a.texts?.[k], b.texts?.[k]])}
        />
        <small>Daily Operations events. Periods without full daily coverage show unavailable.</small>
      </Panel>
    );
  return (
    <Panel title="Sales">
      <Table
        heads={["Measure", "Selected", "Previous"]}
        rows={[
          ...Object.entries(metrics).map(([k, label]) => [
            label,
            a.totals[k as Metric],
            b.coverage === "full" ? b.totals[k as Metric] : null,
          ]),
          ...(["binder", "deposits", "refunds", "spend"] as const).map((k) => [
            k,
            money(a.totals[k]),
            b.coverage === "full" ? money(b.totals[k]) : null,
          ]),
        ]}
      />
      <small>
        Bookings use book date. Cancellations and refunds use cancel date. Net subtracts cancellation events, including
        cancellations of earlier bookings.
      </small>
      {data.pulse && <details>
        <summary>Compare with Today at the same cutoff</summary>
        <Table heads={["Measure","Insights","Today"]} rows={[
          ["Leads",a.totals.leads,data.pulse.leads],
          ["Bookings",a.totals.bookings,data.pulse.bookings],
          ["Cancellations",a.totals.cancellations,data.pulse.cancellations],
          ["Texts sent",a.texts?.sent,data.pulse.texts],
        ]}/>
        <small>Today counts activity as recorded. Insights groups bookings and cancellations by their effective dates and includes leads eligible for reporting. Backdated records can change the comparison.</small>
      </details>}
    </Panel>
  );
}

export function InsightsWindow() {
  const p = useSearchParams();
  if (
    p.has("period") ||
    p.has("sources") ||
    p.has("compare") ||
    p.has("basis") ||
    p.has("cmp") ||
    ["team", "bookings", "reviews"].includes(p.get("tab") ?? "")
  )
    return <AnalyticsPage />;
  return <WindowView />;
}

function WindowView() {
  const p = useSearchParams();
  const router = useRouter();
  const owner = useDashboardRole() === "owner";
  const tab = Object.hasOwn(tabs, p.get("tab") ?? "") ? p.get("tab")! : "overview";
  const unit = p.get("unit") || "day";
  const date = p.get("date") || "";
  const href = (k: string, u = unit, d = date) => "/insights?tab=" + k + "&" + paramsFor(u, d);
  const query = paramsFor(unit, date);
  const q = useQuery({
    queryKey: ["insights-window", query],
    queryFn: () => registryRequestJson<WindowData>("api/v1/admin/insights/window?" + query),
    retry: false,
  });
  const data = q.data;
  return (
    <div className="crm-page ws-stack" style={{ padding: 0 }}>
      <PageHeader
        title="Insights"
        right={
          <>
            <Link className="crm-link" href="/insights?period=this_month">
              Detailed analytics
            </Link>
            {owner && data && !q.isError && <CreateReport key={data.revision} data={data} date={date} />}
          </>
        }
      />
      <div className="ws-tools">
        <WorkspaceTabs
          label="Period"
          active={unit}
          tabs={{ day: "Day", week: "Week", month: "Month", year: "Year" }}
          href={(u) => href(tab, u)}
        />
        <div className="ws-dates">
          <button
            className="crm-button"
            aria-label="Previous period"
            disabled={!data}
            onClick={() => router.push(href(tab, unit, data?.previous ?? ""))}
          >
            ←
          </button>
          <input
            aria-label="Report date"
            type="date"
            value={date || data?.current.range.start || ""}
            onChange={(e) => router.push(href(tab, unit, e.target.value))}
          />
          <button
            className="crm-button"
            aria-label="Next period"
            disabled={!data?.next}
            onClick={() => router.push(href(tab, unit, data?.next ?? ""))}
          >
            →
          </button>
        </div>
      </div>
      {data && (
        <small>
          {period(data.current.range)} · vs {period(data.prior.range)}
        </small>
      )}
      <WorkspaceTabs tabs={tabs} active={tab} href={href} label="Insights views" />
      {q.isError && (
        <p role="alert">
          Couldn’t refresh this period. {data && "Previous reading shown."}{" "}
          <button className="crm-link" onClick={() => void q.refetch()}>
            Try again
          </button>{" "}
          · <Link href="/insights">Today</Link>
        </p>
      )}
      {q.isPending && <p role="status">Loading activity…</p>}
      {tab === "websites" ? (
        <Websites unit={unit} date={date} />
      ) : (
        data && (tab === "overview" ? <Overview data={data} href={href} /> : <Breakdown data={data} tab={tab} />)
      )}
      {data && <Stamp iso={data.observed} />}
    </div>
  );
}
