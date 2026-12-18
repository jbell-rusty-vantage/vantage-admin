"use client";

import { useId } from "react";
import { DeskIcon } from "../desk-icons";
import { useRepMetrics } from "../data/use-desk-reads";
import { useDeskLiveStatus } from "../data/use-desk-live";
import { absoluteTime } from "../lib/format";
import type { SalesOutreachRepMetricsDto } from "@/lib/api/salesOutreach";
import { deskCopy } from "../outreach-desk-copy";
import { ReadFailure, SkeletonLine } from "../primitives";

const c = deskCopy.binder;
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

function dayMonthYear(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}-${month}-${year}`;
}

function periodLabel(window: "today" | "week_to_date", official: SalesOutreachRepMetricsDto["official_binder"]): string {
  const range = official.windows[window];
  return window === "today" ? dayMonthYear(range.from) : `${dayMonthYear(range.from)} – ${dayMonthYear(range.to)}`;
}

export function BinderCard({ agentId, available = true }: { agentId: string | null; available?: boolean }) {
  const id = useId();
  const query = useRepMetrics(agentId, available);
  const live = useDeskLiveStatus();
  const data = available ? query.data : undefined;
  const official = data?.official_binder;
  const partial = official && (official.missing_amount_count > 0 || official.missing_book_date_count > 0);
  const amount = query.error || !available ? deskCopy.text.unavailable : official ? dollars.format(official.today) : "…";
  return (
    <>
    <button type="button" className="od-button od-filter od-binder-trigger" popoverTarget={id}>
      <DeskIcon name="cash" />
      <span>{c.title}<span>{c.windows.today} · {amount}</span>
        {partial && !query.error && <span className="od-text-amber">{c.knownSubtotal}</span>}
      </span>
      <DeskIcon name="down" size={14} />
    </button>
    <section popover="auto" id={id} className="od-card od-pop od-binder" aria-labelledby="od-binder-title" aria-busy={query.isFetching} data-testid="binder-card">
      <h2 id="od-binder-title" className="od-card__title">{c.title}</h2>
      <p className="od-binder__note">{c.basis}</p>
      {!available ? <p className="od-binder__note">{c.unavailable}</p> : null}
      {available && query.error ? <ReadFailure inset what={c.title} error={query.error} staleAsOf={data?.as_of ?? null} onRetry={() => void query.refetch()} testId="binder-read-error" /> : null}
      <div className="od-binder__totals">
        {(["today", "week_to_date"] as const).map((window) => (
          <div key={window}>
            <span className="od-binder__label">{c.windows[window]}{partial ? ` · ${c.knownSubtotal}` : ""}</span>
            <strong className="od-binder__value" data-testid={`binder-${window}`}>{official ? dollars.format(official[window]) : !available || query.error ? deskCopy.text.unavailable : <SkeletonLine width={90} />}</strong>
            {official ? <span className="od-binder__period">{periodLabel(window, official)}</span> : null}
          </div>
        ))}
      </div>
      {official?.missing_amount_count ? <p className="od-binder__note od-text-amber">{c.missingAmounts(official.missing_amount_count)}</p> : null}
      {official?.missing_book_date_count ? <p className="od-binder__note od-text-amber">{c.missingDates(official.missing_book_date_count)}</p> : null}
      {data ? <p className="od-binder__note" title={absoluteTime(data.as_of)}>{deskCopy.live.updated}: {absoluteTime(data.as_of)}{live !== "live" ? ` · ${c.stale}` : ""}</p> : null}
    </section>
    </>
  );
}
