"use client";
/**
 * Bookings → Conflicts (B8b): the Owner's list of disagreements between Vantage, Granot and the Booked Deals sheet,
 * largest amount first. A button opens the existing form with the values filled in; Keep as is records the decision.
 */
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, RefreshCw } from "lucide-react";
import { useUrlState } from "@/components/records";
import { Chip, formatMoney, formatRelative, Notice, PageHeader, ReadFailure, SearchBox, Segmented, SkeletonLine } from "@/components/ui/crm";
import { CONFLICT_KINDS, decideBookingConflict, type BookingConflict, type ConflictState } from "@/lib/api/bookingConflicts";
import { RegistryApiError } from "@/lib/api/registryRequest";
import { queryKeys } from "@/lib/query/keys";
import { ConflictCard } from "./conflict-card";
import { CONFLICTS_COPY as COPY, KIND_LABEL } from "./conflicts-copy";
import { conflictsUrlUpdate, filterConflicts, PAGE_SIZE, parseConflictsUrl, type ConflictsUrlState } from "./conflicts-model";
import { useBookingConflicts, useConflictCheck } from "./use-booking-conflicts";

function CheckBar() {
  const { overview, run } = useConflictCheck();
  const data = overview.data;
  const problem = !data ? null
    : !data.enabled || !data.conflicts_enabled ? COPY.off
    : !data.owner_sheet_connected ? COPY.notConnected
    : data.attempt?.status === "failed" ? `${COPY.checkFailed} ${data.attempt.error?.message ?? ""}`.trim() : null;
  const failure = run.error instanceof Error ? run.error.message : null;
  return (
    <>
      <div className="cf-check">
        <span>{data?.result ? COPY.checked(formatRelative(data.result.finished_at)) : overview.isSuccess ? COPY.never : ""}</span>
        <button type="button" className="crm-button crm-button--quiet crm-button--sm" disabled={run.isPending || data?.running} onClick={() => run.mutate()} data-testid="conflicts-check">
          <RefreshCw aria-hidden="true" width={14} height={14} />
          {run.isPending || data?.running ? COPY.checking : COPY.checkNow}
        </button>
      </div>
      <p className="cf-check__note" role="status">{failure ?? (run.isSuccess ? COPY.checkDone : problem ?? "")}</p>
    </>
  );
}

export function ConflictsPage() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { state, kind } = useMemo(() => parseConflictsUrl(searchParams), [searchParams]);
  const update = useUrlState<Partial<ConflictsUrlState>>(conflictsUrlUpdate);
  const [q, setQ] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const list = useBookingConflicts(state);
  const counts = list.data?.counts;
  const shown = filterConflicts(list.data?.items ?? [], kind, q);

  const decide = useMutation({
    mutationFn: (input: { conflict: BookingConflict; action: "keep_as_is" | "undo_keep_as_is"; note?: string }) =>
      decideBookingConflict(input.conflict, input.action, input.note),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.bookingConflicts.all }),
  });
  const stale = decide.error instanceof RegistryApiError && decide.error.status === 409;
  const show = (patch: Partial<ConflictsUrlState>) => {
    setLimit(PAGE_SIZE);
    decide.reset();
    update(patch);
  };

  return (
    <div className="crm-page record-list" style={{ padding: 0 }} data-testid="conflicts-page">
      <PageHeader title={COPY.title} help={COPY.help} right={<CheckBar />} />
      <div className="record-controls">
        <div className="crm-toolbar">
          {/* The box reports from inside its own state update, so the page changes on the next tick. */}
          <SearchBox className="cf-search" value={q} onSearch={(next) => queueMicrotask(() => { setQ(next); setLimit(PAGE_SIZE); })} placeholder={COPY.search} />
          <Segmented<ConflictState>
            label={COPY.stateLabel}
            value={state}
            options={(["open", "dismissed", "resolved"] as const).map((value) => ({ value, label: COPY.states[value], count: counts?.by_state[value] ?? null }))}
            onChange={(next) => show({ state: next, kind: null })}
          />
        </div>
        {state === "open" && counts ? (
          <div className="cf-kinds" role="group" aria-label={COPY.kindsLabel}>
            <Chip small active={!kind} onClick={() => show({ kind: null })}>{COPY.allKinds}</Chip>
            {CONFLICT_KINDS.filter((k) => counts.open_by_kind[k] || k === kind).map((k) => (
              <Chip key={k} small active={kind === k} onClick={() => show({ kind: kind === k ? null : k })}>
                {KIND_LABEL[k]} {counts.open_by_kind[k] ?? 0}
              </Chip>
            ))}
            <span className="cf-stake"><small>{COPY.atStake}</small> {formatMoney(counts.money_at_stake, { cents: true })}</span>
          </div>
        ) : null}
      </div>
      {decide.isError ? <ReadFailure what={stale ? "" : COPY.keep} error={stale ? COPY.stale : decide.error} testId="conflicts-decision-error" /> : null}
      {list.isLoading ? <div className="crm-card cf-card" aria-busy="true"><SkeletonLine width="40%" height={18} /><SkeletonLine /><SkeletonLine width="70%" /></div> : null}
      {list.isError ? <ReadFailure what={COPY.loadFailed} error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && !shown.length ? <Notice icon={CircleAlert} title={kind || q ? COPY.emptyFiltered : COPY.empty[state]} testId="conflicts-empty" /> : null}
      <div className="cf-list">
        {shown.slice(0, limit).map((conflict) => (
          <ConflictCard
            key={`${conflict._id}:${conflict.state}`}
            conflict={conflict}
            pending={decide.isPending}
            onKeep={(note) => decide.mutate({ conflict, action: "keep_as_is", note })}
            onUndo={() => decide.mutate({ conflict, action: "undo_keep_as_is" })}
          />
        ))}
      </div>
      {shown.length > limit ? (
        <button type="button" className="crm-button crm-button--quiet" onClick={() => setLimit(limit + PAGE_SIZE)}>
          {COPY.showMore(Math.min(PAGE_SIZE, shown.length - limit))}
        </button>
      ) : null}
    </div>
  );
}
