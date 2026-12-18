"use client";
/**
 * Owner-only Systems: live MongoDB diagnostics and locations/sheet capacity have separate URL tabs.
 * Only the selected tab mounts its readers. Database state comes exclusively from Operations.
 */
import { WorkspaceTabs, Entry, Panel, Stamp, extensionListing, Product } from "../workspaces/shared";
import { RegistryIssues } from "../setup/registry-overview";
import { fetchGranotLifecycleHealth } from "@/lib/api/granotLifecycle";
import { SheetQueuePage } from "../sheet-queue/sheet-queue-page";
import { Websites } from "../insights/window";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { PageHeader, ReadFailure, SkeletonLine } from "@/components/ui/crm/primitives";
import { fetchSystemsCapacity, fetchSystemsLocations, patchSystemsLocations, type SystemsCapacity, type SystemsLocations } from "@/lib/api/systems";
import { queryKeys } from "@/lib/query/keys";
import { mongoHealthKeys } from '@/lib/api/mongoHealth';
import { SETUP_ROUTES } from "@/lib/setup/setup-links";
import { CapacityCard } from "./capacity-card";
import { LocationsList } from "./locations-list";
import { checkedTime, sheetCardView } from "./systems-model";
import { SYSTEMS_COPY as copy } from "./systems-copy";
import { MongoHealth } from './mongo-health';
import { DatabaseStorageCard } from './database-projection';
import { WebsitePreviewLocations } from './website-previews';

function Skeletons({ label }: { label: string }) {
  return (
    <div className="crm-card sy-skeleton" role="status" aria-label={label}>
      <SkeletonLine height={16} />
      <SkeletonLine height={16} width="70%" />
      <SkeletonLine height={16} width="55%" />
    </div>
  );
}

/** Pure over its props so a static-markup test can render the capacity part from a fixture. */
export function CapacitySection({ capacity, now }: { capacity: SystemsCapacity; now: Date }) {
  return (
    <section className="sy-section" aria-labelledby="systems-capacity-title" data-testid="systems-capacity">
      <h2 id="systems-capacity-title" className="sy-section__title">
        {copy.capacity.title}
      </h2>
      <div className="sy-cards">
        {capacity.sheets.map((sheet) => (
          <CapacityCard key={sheet.workbook} view={sheetCardView(sheet, now)} />
        ))}
      </div>
    </section>
  );
}

function SystemLocations() {
  const queryClient = useQueryClient();
  const locations = useQuery({ queryKey: queryKeys.systems.locations(), queryFn: fetchSystemsLocations });
  const capacity = useQuery({ queryKey: queryKeys.systems.capacity(), queryFn: () => fetchSystemsCapacity(), refetchInterval: 5 * 60_000 });
  const [throttled, setThrottled] = useState(false);
  const [editing, setEditing] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const refresh = useMutation({
    mutationFn: () => fetchSystemsCapacity({ refresh: true }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.systems.capacity(), data);
      setThrottled(!data.refreshed);
      void locations.refetch();
      void queryClient.invalidateQueries({ queryKey: mongoHealthKeys.summary });
    },
  });
  const save = useMutation({
    mutationFn: patchSystemsLocations,
    onSuccess: (data: SystemsLocations) => {
      queryClient.setQueryData(queryKeys.systems.locations(), data);
      setEditing(false);
      setJustSaved(true);
    },
  });

  const stamp = checkedTime(capacity.data?.generated_at);
  const header = (
    <div className="sy-refresh">
      {stamp ? (
        <span className="sy-stamp" data-testid="systems-checked">
          {copy.checked(stamp)}
        </span>
      ) : null}
      <button type="button" className="crm-button sy-action" onClick={() => refresh.mutate()} disabled={refresh.isPending} data-testid="systems-refresh">
        <RefreshCw aria-hidden="true" width={15} height={15} className={refresh.isPending ? "sy-spin" : undefined} />
        {refresh.isPending ? copy.refreshing : copy.refresh}
      </button>
    </div>
  );

  return (
    <div className="sy-section" data-testid="system-locations">
      <div className="sy-section__head"><p className="sy-muted">{copy.locationsDescription}</p>{header}</div>
      {throttled ? (
        <p className="sy-muted" role="status">
          {copy.refreshThrottled}
        </p>
      ) : null}
      {refresh.isError ? <ReadFailure what={copy.capacity.readFailure} error={refresh.error} /> : null}

      {locations.isPending ? (
        <Skeletons label={copy.locations.title} />
      ) : locations.isError ? (
        <ReadFailure what={copy.locations.readFailure} error={locations.error} onRetry={() => void locations.refetch()} />
      ) : (
        <LocationsList
          data={locations.data}
          editing={editing}
          saving={save.isPending}
          saveError={save.isError ? (save.error instanceof Error ? save.error.message : String(save.error)) : null}
          justSaved={justSaved && !editing}
          onEditToggle={(next) => {
            setEditing(next);
            setJustSaved(false);
            save.reset();
          }}
          onSave={(patch) => save.mutate(patch)}
        />
      )}

      <WebsitePreviewLocations />
      <DatabaseStorageCard />
      {capacity.isPending ? (
        <Skeletons label={copy.capacity.title} />
      ) : capacity.isError ? (
        <ReadFailure what={copy.capacity.readFailure} error={capacity.error} onRetry={() => void capacity.refetch()} />
      ) : (
        <CapacitySection capacity={capacity.data} now={new Date(capacity.data.generated_at)} />
      )}

      <p className="sy-muted sy-crosslink">
        {copy.partnerHealth}{" "}
        <Link href={SETUP_ROUTES.connections} className="crm-link crm-strong">
          {copy.partnerHealthLink}
        </Link>
      </p>
    </div>
  );
}

const tabs={overview:"Overview",websites:"Websites",mongo:"Mongo Health",sheets:"Sheets",locations:"System locations"};
export type SystemsTab=keyof typeof tabs;

function useCapacity(){
  return useQuery({queryKey:queryKeys.systems.capacity(),queryFn:()=>fetchSystemsCapacity(),retry:false,refetchInterval:300000});
}

function Overview(){
  const capacity=useCapacity();
  const granot=useQuery({queryKey:queryKeys.granotLifecycle.health(),queryFn:fetchGranotLifecycleHealth,retry:false,refetchInterval:60000});
  const sync=capacity.data?.sheets;
  const issues=sync?.filter(s=>s.error||s.sync?.failed||s.sync?.stuck.count||s.status.colour==="red"||s.status.colour==="amber");
  return <div className="ws-stack">
    <RegistryIssues/>
    {!!issues?.length && <Panel title="Workbook alerts">{issues.map(s=><Entry key={s.workbook} href={"/systems?tab=sheets&view="+(s.sync?.stuck.count?"stuck":s.sync?.failed?"failed":"awaiting")} title={s.label} detail={s.error?"Reading unavailable":s.status.reason} action="Inspect"/>)}</Panel>}
    <div className="ws-grid">
      <Panel title="Service checks" action={<Link href="/setup/connections" className="crm-link">Connections</Link>}>
        <Entry mark="mongo" title="MongoDB Atlas" href="/systems?tab=mongo" detail="Disk, members, collections and indexes" action="Health"/>
        <Entry mark="sheets" title="Google Sheets" href="/systems?tab=sheets" detail={sync?.length?sync.map(s=>s.label+" · "+(s.sync?s.sync.pending+" pending · "+s.sync.failed+" failed · "+s.sync.stuck.count+" stuck":"Unavailable")).join(" / "):capacity.isPending?"Checking…":"Unavailable"} action="Queue"/>
        <Entry mark="granot" title="Granot intake" href="/granot-lifecycle/health" detail={granot.data?<>{granot.data.receipts.due_count} due · {granot.data.receipts.dead_letter_count} undelivered <Stamp iso={granot.data.generated_at}/>{granot.isError && "Last reading · Refresh failed"}</>:granot.isPending?"Checking…":"Unavailable"} action="Inspect"/>
        <Entry mark="extension" title="Granot Sync" href={extensionListing} detail="Chrome extension" action="View listing"/>
        <Entry mark="vercel" title="Vercel Websites" href="/systems?tab=websites" detail="Traffic and recorded forms" action="Analytics"/>
        <Entry title="System locations" href="/systems?tab=locations" detail="Sites, services and workbooks" action="Open"/>
      </Panel>
      <div className="ws-stack">
        <DatabaseStorageCard/>
        <Panel title="Workbook capacity" action={<Stamp iso={capacity.data?.generated_at}/>}>
          {capacity.isError && <p role="alert">Capacity refresh failed. Any values shown are from the last reading.</p>}
          {capacity.isPending?"Loading capacity…":sync?.length?sync.map(s=><Entry key={s.workbook} title={s.label} href="/systems?tab=sheets" detail={s.error?"Unavailable":s.status.reason} action={s.cells?s.cells.pct.toFixed(1)+"% used":"Unavailable"}/>):"No workbook readings"}
        </Panel>
      </div>
    </div>
  </div>;
}

function Sheets(){
  const capacity=useCapacity();
  return <div className="ws-stack">
    <Panel title={<><Product name="sheets"/> Workbook tabs</>} action={<Stamp iso={capacity.data?.generated_at}/>}>
      <p><b>Master Leads</b> · Forms, Calls, Duplicate Forms, Duplicate Calls, Bad Form Leads, Bad Call Leads</p>
      <p><b>Master Booked</b> · Booked Deals, Cancelled Deals</p>
      <small>Job completion records the worker’s result. Saved row positions can change. Choose Verify fields on a job or record to find the current rows and check linked values.</small>
    </Panel>
    {capacity.isError && <p role="alert">Capacity refresh unavailable.</p>}
    {capacity.data && <CapacitySection capacity={capacity.data} now={new Date(capacity.data.generated_at)}/>}
    <SheetQueuePage/>
  </div>;
}

export function SystemsPage({tab="overview"}:{tab?:SystemsTab}){
  return <div className="crm-page ws-stack sy-page" style={{padding:0}} data-testid="systems-page">
    <PageHeader title="Systems"/>
    <WorkspaceTabs label="Systems views" active={tab} tabs={tabs} href={k=>"/systems?tab="+k}/>
    {tab==="mongo"?<MongoHealth/>:tab==="locations"?<SystemLocations/>:tab==="websites"?<Websites/>:tab==="sheets"?<Sheets/>:<Overview/>}
  </div>;
}
