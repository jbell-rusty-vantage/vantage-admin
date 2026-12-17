"use client";

import { SaveSheetReceipt } from "@/components/records/sheet-write-receipt";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { leadPageHref } from "@/components/operational/record-href";
import { listQuery, tabFromPanel } from "@/components/records/record-nav";
import { rememberListScroll, useRestoreListScroll } from "@/components/records/list-scroll";
import { useLeadPipeline } from "./use-lead-pipeline";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, FileText, ListChecks, Phone, Plus, Users } from "lucide-react";
import { CreateLeadForm } from "@/components/manual/create-lead-form";
import { useDashboardRole } from "@/components/layout/dashboard-role-context";
import { duplicateReadOnlyBannerCopy } from "@/components/operational/operational-copy";
import { invalidateOperationalMutations } from "@/components/operational/operational-helpers";
import { SheetContainsPanel } from "@/components/operational/sheet-contains-panel";
import { formatCount } from "@/components/ui/crm/format";
import {
  ActiveFilterChips,
  MoreFiltersCard,
  MoreFiltersChip,
  RecordDrawer,
  RecordList,
  SearchRow,
  SelectBar,
  useInfiniteScroll,
  useSheetVerify,
  useUrlState,
  VerifyToggleButton,
} from "@/components/records";
import {
  CrmSelect,
  DensityToggle,
  Notice,
  PageHeader,
  ReadFailure,
  Segmented,
  SummaryCard,
  useDensity,
} from "@/components/ui/crm/primitives";
import {
  fetchAdminDetail,
  getRecordId,
  updateLeadNoSync,
  updateProductionRecord,
} from "@/lib/api/admin";
import { useFacetOptions } from "@/lib/api/facets";
import {
  leadClientNarrowing,
  type LeadItem,
  type LeadKind,
  type LeadSort,
  type LeadStatus,
  type LeadShow,
} from "@/lib/api/leads";
import { LOCAL_TYPE_OPTIONS, MOVE_SIZE_OPTIONS } from "@/lib/constants/domain";
import { LeadCard } from "./lead-card";
import { LeadRow, LeadRowHeader } from "./lead-row";
import { LEADS_COPY } from "./leads-copy";
import { activeLeadFilters, CLEAR_ALL_FILTERS, leadsUrlUpdate, parseLeadsUrl, type LeadsUrlState } from "./leads-url";

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function LeadsWorkspace() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const facets = useFacetOptions();
  const role = useDashboardRole();
  const isOwner = role === "owner";
  // Harbor Blue: compact rows that open the full record are the default; cards stay one toggle away.
  const [density, setDensity] = useDensity(LEADS_COPY.density, "compact");

  const state = useMemo(() => parseLeadsUrl(searchParams), [searchParams]);

  const update = useUrlState<Partial<LeadsUrlState>>(leadsUrlUpdate);

  // ---- Catalog: source granularities (grouped by Source Company), roster -------------------------------------
  const catalog = facets.catalog;
  const companies = useMemo(() => (catalog?.source_companies ?? []).filter((row) => row.company_slug), [catalog]);
  const granularities = useMemo(() => catalog?.source_granularities ?? [], [catalog]);
  const companyLabelBySlug = useMemo(
    () => new Map(companies.map((row) => [row.company_slug.toLowerCase(), row.owner_label])),
    [companies],
  );
  // Every feed is selectable, even on All leads; a picked kind only hides the other channel's feeds.
  const feedRows = useMemo(
    () => granularities.filter((row) => !state.kind || !row.channel || row.channel === state.kind),
    [granularities, state.kind],
  );
  const feedChannel = state.feed ? (granularities.find((row) => row.granularity_key === state.feed)?.channel ?? null) : null;
  const rosterAll = facets.agentIdOptions;
  const rosterActive = useMemo(
    () => (catalog?.agents ?? []).filter((agent) => agent.active && agent.id).map((agent) => ({ value: agent.id, label: agent.name })),
    [catalog],
  );
  const agentLabelById = useMemo(() => new Map(rosterAll.map((option) => [option.value, option.label])), [rosterAll]);

  // ---- The two lists, merged in the list's order (shared with the lead's full page) ------------------------
  const pipeline = useLeadPipeline(state);
  const { formQuery, callQuery, formItems, callItems, visibleItems, canFetchMore, isLoading, isRefreshing, loadError } = pipeline;
  const { formTotal, callTotal, totalsExact, sumTotal } = pipeline;
  const narrowing = leadClientNarrowing(state);
  const sentinelRef = useInfiniteScroll({
    canFetchMore,
    fetchMore: pipeline.fetchMore,
    visibleCount: visibleItems.length,
  });

  // ---- A lead opens its own page (Owner, December 17); old drawer links (`?lead=`) redirect there ------------
  const router = useRouter();
  const listSearch = listQuery(searchParams ?? new URLSearchParams());
  const resolveQuery = useQuery({
    queryKey: ["leads", "resolve-kind", state.lead],
    enabled: Boolean(state.lead) && !state.lk,
    retry: false,
    queryFn: async (): Promise<LeadKind> => {
      try {
        await fetchAdminDetail("form-leads", state.lead!);
        return "form";
      } catch {
        await fetchAdminDetail("call-leads", state.lead!);
        return "call";
      }
    },
  });
  const redirectKind = state.lk ?? resolveQuery.data ?? null;
  useEffect(() => {
    if (state.lead && redirectKind) router.replace(leadPageHref(redirectKind, state.lead, listSearch, tabFromPanel(state.panel)));
  }, [redirectKind, state.lead, state.panel, listSearch, router]);
  useRestoreListScroll(`/leads${listSearch}`, visibleItems.length > 0);
  const openLead = useCallback(
    (item: LeadItem) => {
      // Back on the record page returns here, to the same filters and scroll position.
      rememberListScroll(`/leads${listSearch}`);
      router.push(leadPageHref(item.__kind, getRecordId(item), listSearch));
    },
    [router, listSearch],
  );

  // ---- Card actions -----------------------------------------------------------------------------------------
  const [actionError, setActionError] = useState<string | null>(null);
  /** The latest card action (assign, hide/show in sheets) and what its answer says about the sheet write. */
  const [actionSave, setActionSave] = useState<{ result: unknown; model: "FormLead" | "CallLead"; id: string } | null>(null);
  const assignMutation = useMutation({
    mutationFn: ({ item, agentId }: { item: LeadItem; agentId: string }) =>
      // The Desk `assign` command (source manual) is server work; this is the same write the panel's Edit tab makes.
      updateProductionRecord(item.__kind === "form" ? "form-leads" : "call-leads", getRecordId(item), {
        receiver_agent: agentId,
        receiver_agent_source: "manual",
      }),
    onSuccess: async (result, { item }) => {
      setActionError(null);
      setActionSave({ result, model: item.__kind === "form" ? "FormLead" : "CallLead", id: getRecordId(item) });
      await invalidateOperationalMutations(queryClient);
    },
    onError: (error) => setActionError(errorMessage(error, "Assign failed.")),
  });
  const hideMutation = useMutation({
    mutationFn: (item: LeadItem) =>
      updateLeadNoSync(item.__kind === "form" ? "form-leads" : "call-leads", getRecordId(item), item.no_sync !== true),
    onSuccess: async (result, item) => {
      setActionError(null);
      setActionSave({ result, model: item.__kind === "form" ? "FormLead" : "CallLead", id: getRecordId(item) });
      await invalidateOperationalMutations(queryClient);
    },
    onError: (error) => setActionError(errorMessage(error, "Update failed.")),
  });

  // ---- Verify in Master Sheet -------------------------------------------------------------------------------
  const kindById = new Map<string, LeadKind>([...formItems, ...callItems].map((item) => [getRecordId(item), item.__kind]));
  const verify = useSheetVerify({ modelFor: (id) => (kindById.get(id) === "call" ? "CallLead" : "FormLead") });
  const visibleIds = visibleItems.map((item) => getRecordId(item));

  // ---- Filter row -------------------------------------------------------------------------------------------
  const [moreOpen, setMoreOpen] = useState(false);
  const chips = activeLeadFilters(state, {
    company: (slug) => companyLabelBySlug.get(slug.toLowerCase()),
    feed: (key) => facets.granularityLabelByKey.get(key.toLowerCase()),
    agent: (id) => agentLabelById.get(id),
    local: (value) => LOCAL_TYPE_OPTIONS.find((option) => option.value === value)?.label,
  });
  const hasFilters = chips.length > 0 || Boolean(state.q);
  const clearAll = () => update(CLEAR_ALL_FILTERS);
  const feedOptions = [
    { value: "", label: LEADS_COPY.sourceAll },
    ...feedRows.map((row) => ({
      value: row.granularity_key,
      label: row.owner_label,
      group: row.company_owner_label || companyLabelBySlug.get(row.company_slug.toLowerCase()) || row.company_slug,
    })),
  ];
  const agentOptions = [
    { value: "", label: LEADS_COPY.agentAll },
    { value: "unassigned", label: LEADS_COPY.agentUnassigned },
    ...rosterAll.map((option) => ({ value: option.value, label: option.label })),
  ];
  const clientNarrowed = narrowing.bad || narrowing.unassigned;
  const needsFeedNote = Boolean(state.company && !state.feed);

  return (
    <div className="crm-page" style={{ padding: 0 }} data-testid="leads-workspace">
      <PageHeader
        title={LEADS_COPY.title}
        subtitle={LEADS_COPY.subtitle}
        help={LEADS_COPY.help}
        right={
          <>
            {isOwner ? <VerifyToggleButton verify={verify} /> : null}
            <button type="button" className="crm-button crm-button--primary" onClick={() => update({ isNew: true })}>
              <Plus aria-hidden="true" width={16} height={16} />
              {LEADS_COPY.newLead}
            </button>
          </>
        }
      />

      <SearchRow<LeadSort>
        q={state.q}
        onSearch={(q) => update({ q }, { replace: true })}
        placeholder={LEADS_COPY.searchPlaceholder}
        refreshing={isRefreshing}
        sort={state.sort}
        sortOptions={LEADS_COPY.sortOptions}
        onSort={(sort) => update({ sort })}
      />

      <div className="crm-toolbar">
        <Segmented<"all" | LeadKind>
          label={LEADS_COPY.kindLabel}
          value={state.kind ?? "all"}
          options={LEADS_COPY.kindOptions}
          onChange={(kind) => {
            // A feed of the other channel cannot survive the kind switch; any other feed stays picked.
            const keepFeed = !state.feed || kind === "all" || !feedChannel || feedChannel === kind;
            update({ kind: kind === "all" ? null : kind, ...(keepFeed ? {} : { feed: null }) });
          }}
        />
        <Segmented<LeadStatus>
          label={LEADS_COPY.statusLabel}
          value={state.status}
          options={LEADS_COPY.statusOptions}
          onChange={(status) => update({ status })}
        />
        <CrmSelect
          label={LEADS_COPY.sourceLabel}
          value={state.feed ?? ""}
          options={feedOptions}
          active={Boolean(state.feed)}
          onChange={(feed) => update({ feed: feed || null, company: null })}
        />
        <CrmSelect
          label={LEADS_COPY.agentLabel}
          value={state.agent ?? ""}
          options={agentOptions}
          active={Boolean(state.agent)}
          onChange={(agent) => update({ agent: agent || null })}
        />
        <CrmSelect<LeadShow>
          label={LEADS_COPY.showLabel}
          value={state.show}
          options={LEADS_COPY.showOptions}
          active={state.show !== "regular"}
          onChange={(show) => update({ show })}
        />
        <MoreFiltersChip open={moreOpen} onToggle={() => setMoreOpen((open) => !open)} />
        <span className="crm-toolbar__spacer" />
        <DensityToggle value={density} onChange={setDensity} />
      </div>

      {moreOpen ? (
        <MoreFiltersCard testId="leads-more-filters">
            <CrmSelect
              label={LEADS_COPY.dateOn}
              value={state.dateField}
              options={LEADS_COPY.dateOptions as unknown as { value: "timestamp" | "move_date"; label: string }[]}
              onChange={(dateField) => update({ dateField })}
            />
            <label className="crm-toolbar">
              <span className="sr-only">{LEADS_COPY.dateFrom}</span>
              <input type="date" className="crm-input" aria-label={LEADS_COPY.dateFrom} value={state.from ?? ""} onChange={(event) => update({ from: event.target.value || null })} />
            </label>
            <label className="crm-toolbar">
              <span className="sr-only">{LEADS_COPY.dateTo}</span>
              <input type="date" className="crm-input" aria-label={LEADS_COPY.dateTo} value={state.to ?? ""} onChange={(event) => update({ to: event.target.value || null })} />
            </label>
            <CrmSelect
              label={LEADS_COPY.hiddenLabel}
              value={state.noSync}
              options={LEADS_COPY.hiddenOptions as unknown as { value: "any" | "yes" | "no"; label: string }[]}
              active={state.noSync !== "any"}
              onChange={(noSync) => update({ noSync })}
            />
            <CrmSelect
              label={LEADS_COPY.moveSizeLabel}
              value={state.moveSize ?? ""}
              options={[{ value: "", label: LEADS_COPY.moveSizeAny }, ...MOVE_SIZE_OPTIONS.map((option) => ({ value: option.value, label: option.label }))]}
              active={Boolean(state.moveSize)}
              onChange={(moveSize) => update({ moveSize: moveSize || null })}
            />
            <CrmSelect
              label={LEADS_COPY.localLabel}
              value={state.local ?? ""}
              options={[{ value: "", label: LEADS_COPY.localAny }, ...LOCAL_TYPE_OPTIONS.map((option) => ({ value: option.value, label: option.label }))]}
              active={Boolean(state.local)}
              onChange={(local) => update({ local: local || null })}
            />
        </MoreFiltersCard>
      ) : null}

      <ActiveFilterChips chips={chips} onRemove={(patch) => update(patch)} onClearAll={clearAll} testId="leads-active-filters" />

      {needsFeedNote ? <p className="crm-subtitle" style={{ margin: 0 }}>{LEADS_COPY.feedServerNote}</p> : null}
      {state.show === "both" ? <p className="crm-subtitle" style={{ margin: 0 }}>{LEADS_COPY.showBothNote}</p> : null}
      {clientNarrowed ? <p className="crm-subtitle" style={{ margin: 0 }}>{LEADS_COPY.clientNarrowNote}</p> : null}

      <div className="crm-summary-row">
        <SummaryCard
          icon={Users}
          tone="blue"
          title={LEADS_COPY.summaryLeads}
          value={totalsExact && sumTotal !== null ? formatCount(sumTotal) : "—"}
          caption={totalsExact ? undefined : LEADS_COPY.totalPending}
          testId="leads-summary-total"
        />
        <SummaryCard icon={FileText} tone="blue" title={LEADS_COPY.summaryForm} value={totalsExact && typeof formTotal === "number" ? formatCount(formTotal) : "—"} />
        <SummaryCard icon={Phone} tone="blue" title={LEADS_COPY.summaryCall} value={totalsExact && typeof callTotal === "number" ? formatCount(callTotal) : "—"} />
        <SummaryCard icon={ListChecks} tone="gray" title={LEADS_COPY.summaryShowing} value={LEADS_COPY.summaryLoaded(visibleItems.length)} />
      </div>

      {state.show === "duplicates" ? (
        <Notice icon={CircleAlert} title={LEADS_COPY.duplicatesNoticeTitle} tone="amber">
          {duplicateReadOnlyBannerCopy("duplicate-form-leads")}
        </Notice>
      ) : null}
      {actionError ? <ReadFailure what="Lead update failed." error={actionError} /> : null}
      {actionSave && !actionError ? (
        <SaveSheetReceipt key={actionSave.id} result={actionSave.result} record={{ entityModel: actionSave.model, entityId: actionSave.id }} />
      ) : null}

      <SelectBar verify={verify} visibleIds={visibleIds} testId="leads-select-bar" />

      <RecordList<LeadItem>
        items={visibleItems}
        keyOf={(item) => `${item.__kind}:${getRecordId(item)}`}
        loading={isLoading}
        error={loadError}
        onRetry={() => {
          void formQuery.refetch();
          void callQuery.refetch();
        }}
        canFetchMore={canFetchMore}
        fetchingMore={pipeline.fetchingMore}
        sentinelRef={sentinelRef}
        density={density}
        copy={LEADS_COPY}
        emptyTestId="leads-empty"
        stackTestId="leads-stack"
        rowHeader={<LeadRowHeader selectMode={verify.selectMode} />}
        emptyActions={
          hasFilters ? (
            <button type="button" className="crm-button crm-button--quiet" onClick={clearAll}>
              {LEADS_COPY.clearAll}
            </button>
          ) : null
        }
        renderItem={(item) => {
          const id = getRecordId(item);
          if (density === "compact") {
            return (
              <LeadRow
                item={item}
                active={false}
                granularityLabelByKey={facets.granularityLabelByKey}
                companyLabelBySlug={companyLabelBySlug}
                selectMode={verify.selectMode}
                selected={verify.selectedIds.has(id)}
                onToggleSelect={verify.toggleSelected}
                verdict={verify.verdicts.get(id) ?? null}
                onOpen={openLead}
                onToggleHidden={isOwner ? (lead) => hideMutation.mutate(lead) : undefined}
                onMarkBad={isOwner ? (lead) => update({ lead: getRecordId(lead), lk: lead.__kind, panel: "actions" }) : undefined}
              />
            );
          }
          return (
            <LeadCard
              item={item}
              active={false}
              granularityLabelByKey={facets.granularityLabelByKey}
              companyLabelBySlug={companyLabelBySlug}
              selectMode={verify.selectMode}
              selected={verify.selectedIds.has(id)}
              onToggleSelect={verify.toggleSelected}
              verdict={verify.verdicts.get(id) ?? null}
              roster={isOwner ? rosterActive : undefined}
              onAssign={(lead, agentId) => assignMutation.mutate({ item: lead, agentId })}
              onOpen={openLead}
              onToggleHidden={isOwner ? (lead) => hideMutation.mutate(lead) : undefined}
              onMarkBad={isOwner ? (lead) => update({ lead: getRecordId(lead), lk: lead.__kind, panel: "actions" }) : undefined}
            />
          );
        }}
      />


      <SheetContainsPanel
        open={verify.open}
        result={verify.result}
        error={verify.error}
        isChecking={verify.isVerifying}
        onClose={() => verify.setOpen(false)}
      />

      {state.isNew ? (
        <RecordDrawer title={LEADS_COPY.newLeadTitle} onClose={() => update({ isNew: false })} testId="leads-new-sheet">
          <CreateLeadForm />
        </RecordDrawer>
      ) : null}
    </div>
  );
}
