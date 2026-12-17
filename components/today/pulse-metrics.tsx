"use client";
/**
 * Harbor Blue Pulse pieces (VANTAGE-ADMIN-SPRINT-LEDGER, Today reference): the metric strip that picks what the
 * chart draws, the running-total chart (today solid against yesterday dashed, by New York hour) and the compact
 * "Needs attention" rows. Pure over their props; the data comes from the snapshot the Pulse already reads.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, type LucideIcon } from "lucide-react";
import { cx } from "@/components/ui/crm";
import type { DailyOperationsSnapshot } from "@/lib/api/dailyOperations";
import { PULSE_CHART_FIELD, runningTotals, type PulseChartMetric } from "./pulse-math";
import { todayCopy } from "./today-copy";

export type MetricStripItem = {
  key: string;
  label: string;
  value: ReactNode;
  trend?: ReactNode;
  caption?: ReactNode;
  /** Drill-through to the full list (Operations lane or Money). */
  href: string;
  hrefLabel: string;
  /** Set for the metrics the chart can draw; absent ones open `href` instead. */
  chart?: PulseChartMetric;
  testId: string;
};

/** One card, one column per metric. A chartable metric is a toggle; every metric keeps its drill-through link. */
export function MetricStrip({
  items,
  selected,
  onSelect,
}: {
  items: readonly MetricStripItem[];
  selected: PulseChartMetric;
  onSelect: (metric: PulseChartMetric) => void;
}) {
  return (
    <div className="crm-metrics" role="group" aria-label={todayCopy.tiles.stripLabel} data-testid="pulse-tiles">
      {items.map((item) => {
        const body = (
          <>
            <span className="crm-metrics__label">{item.label}</span>
            <strong className="crm-metrics__value">{item.value}</strong>
            {item.trend || item.caption ? (
              <span className="crm-metrics__foot">
                {item.trend}
                {item.caption ? <span className="crm-metrics__caption">{item.caption}</span> : null}
              </span>
            ) : null}
          </>
        );
        return (
          <div key={item.key} className="crm-metrics__cell" data-testid={item.testId}>
            {item.chart ? (
              <button
                type="button"
                className="crm-metrics__main"
                aria-pressed={selected === item.chart}
                onClick={() => onSelect(item.chart!)}
              >
                {body}
              </button>
            ) : (
              <Link href={item.href} className="crm-metrics__main">
                {body}
              </Link>
            )}
            {item.chart ? (
              <Link href={item.href} className="crm-metrics__open" aria-label={item.hrefLabel} title={item.hrefLabel}>
                <ArrowUpRight aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function hourLabel(hour: number): string {
  if (hour === 0) return "12 AM";
  if (hour === 12) return "Noon";
  return hour < 12 ? `${hour} AM` : `${hour - 12} PM`;
}

const CHART_HEIGHT = 190;
const PLOT_TOP = 12;
const PLOT_BOTTOM = 158;

/** A round axis ceiling with four even steps (whole numbers). */
function axisMax(value: number): number {
  if (value <= 4) return 4;
  const step = Math.ceil(value / 4);
  const magnitude = 10 ** Math.floor(Math.log10(step));
  const nice = [1, 2, 2.5, 5, 10].map((n) => n * magnitude).find((n) => n >= step) ?? step;
  return Math.ceil(nice) * 4;
}

/**
 * Running totals for one metric, today through the current hour against yesterday through the whole day. The
 * summary sentence states both numbers at the same hour, so the chart never carries meaning by colour alone.
 */
export function RunningTotalChart({
  snapshot,
  metric,
  nowHour,
  openHref,
}: {
  snapshot: DailyOperationsSnapshot | null;
  metric: PulseChartMetric;
  nowHour: number | undefined;
  openHref: string;
}) {
  const c = todayCopy.chart;
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => setWidth(Math.max(240, Math.round(node.clientWidth)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const field = PULSE_CHART_FIELD[metric];
  const hour = nowHour ?? 23;
  const today = snapshot ? runningTotals(snapshot.hourly.today, field, hour) : [];
  const hasYesterday = Boolean(snapshot && snapshot.metrics.leads.yesterday != null);
  const yesterday = snapshot && hasYesterday ? runningTotals(snapshot.hourly.yesterday, field, 23) : [];
  const todayNow = today.at(-1) ?? 0;
  // The headline count is authoritative. When the read carries no hourly buckets for a non-zero day, say so instead
  // of drawing a flat line that contradicts the strip.
  const headline = snapshot ? Number(metric === "texts" ? snapshot.metrics.texts.today : snapshot.metrics[metric].today) : 0;
  const hourlyMissing = Boolean(snapshot) && (snapshot?.hourly.today.length ?? 0) === 0 && headline > 0;
  const yesterdayNow = hasYesterday ? (yesterday[hour] ?? yesterday.at(-1) ?? 0) : null;
  const max = axisMax(Math.max(1, ...today, ...yesterday));

  const left = 34;
  const right = width - 10;
  const x = (h: number) => left + ((right - left) * h) / 23;
  const y = (n: number) => PLOT_TOP + (PLOT_BOTTOM - PLOT_TOP) * (1 - n / max);
  const path = (values: number[]) => values.map((n, h) => `${h ? "L" : "M"}${x(h).toFixed(1)} ${y(n).toFixed(1)}`).join(" ");
  const ticks = [0, 1, 2, 3, 4].map((i) => (max * i) / 4);
  const title = c.title[metric];

  return (
    <article className="crm-card crm-chart-card" data-testid="pulse-chart" data-chart-metric={metric}>
      <div className="crm-chart-card__head">
        <h2 className="crm-card__title">{title}</h2>
        <span className="crm-small crm-text-muted">{c.subtitle}</span>
      </div>
      <p className="crm-chart-card__legend crm-small crm-text-muted">
        <span className="crm-chart-key" aria-hidden="true" />
        {c.today} <strong className="crm-text-ink">{todayNow}</strong>
        {hasYesterday ? (
          <>
            <span className="crm-chart-key crm-chart-key--past" aria-hidden="true" />
            {c.yesterday} <strong className="crm-text-ink">{yesterdayNow}</strong>
          </>
        ) : (
          <span> · {c.noYesterday}</span>
        )}
        <Link href={openHref} className="crm-link crm-chart-card__open">
          {c.open}
        </Link>
      </p>
      {hourlyMissing ? <p className="crm-small crm-text-muted" role="note">{c.hourlyMissing(headline)}</p> : null}
      <div ref={ref} className="crm-chart-card__plot" hidden={hourlyMissing}>
        <svg width="100%" height={CHART_HEIGHT} role="img" aria-label={c.summary(title, hourLabel(hour), todayNow, yesterdayNow)}>
          <defs>
            <linearGradient id="pulse-shade" x2="0" y2="1">
              <stop stopColor="var(--crm-blue)" stopOpacity=".2" />
              <stop offset="1" stopColor="var(--crm-blue)" stopOpacity=".01" />
            </linearGradient>
          </defs>
          {ticks.map((n) => (
            <g key={n}>
              <path d={`M${left} ${y(n)}H${right}`} stroke="var(--crm-border)" />
              <text x={0} y={y(n) + 4} fontSize={11} fill="var(--crm-muted)">
                {Number.isInteger(n) ? n : n.toFixed(1)}
              </text>
            </g>
          ))}
          {snapshot ? (
            <>
              {today.length > 1 ? <path d={`${path(today)}V${PLOT_BOTTOM}H${left}Z`} fill="url(#pulse-shade)" /> : null}
              {yesterday.length ? <path d={path(yesterday)} fill="none" stroke="var(--crm-muted)" opacity={0.6} strokeWidth={2} strokeDasharray="4 5" /> : null}
              <path d={path(today)} fill="none" stroke="var(--crm-blue)" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
              <circle cx={x(today.length - 1)} cy={y(todayNow)} r={5} fill="var(--crm-blue)" stroke="var(--crm-card)" strokeWidth={2} />
            </>
          ) : null}
          {[0, 6, 12, 18, 23].map((h) => (
            <text key={h} x={x(h)} y={CHART_HEIGHT - 8} fontSize={11} fill="var(--crm-muted)" textAnchor={h === 0 ? "start" : h === 23 ? "end" : "middle"}>
              {h === 23 ? "11 PM" : hourLabel(h)}
            </text>
          ))}
        </svg>
      </div>
    </article>
  );
}

/** One "Needs attention" row: a tinted icon tile, a title and a one-line reason, the whole row opening the work. */
export function AttentionRow({
  icon: Icon,
  title,
  sub,
  href,
  urgent,
  testId,
  children,
}: {
  icon: LucideIcon;
  title: ReactNode;
  sub?: ReactNode;
  href: string;
  urgent?: boolean;
  testId: string;
  children?: ReactNode;
}) {
  return (
    <section className="crm-attn" data-testid={testId}>
      <Link href={href} className="crm-attn__main">
        <span className={cx("crm-attn__tile", urgent && "crm-attn__tile--urgent")} aria-hidden="true">
          <Icon />
        </span>
        <span className="crm-attn__text">
          <b>{title}</b>
          {sub ? <small>{sub}</small> : null}
        </span>
        <ChevronRight className="crm-attn__chevron" aria-hidden="true" />
      </Link>
      {children ? <div className="crm-attn__extra">{children}</div> : null}
    </section>
  );
}
