"use client";

import { skipToken, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  verifySheetFields,
  type FieldResult,
  type SheetContainsEntityModel as Model,
  type SheetContainsItem,
  type SheetContainsResult,
} from "@/lib/api/admin";

type Proofs = Map<string, SheetContainsItem>;
const cacheKey = ["live-sheet-fields"];
const epochs = new WeakMap<QueryClient, number>();
const identity = (model: Model, id: string) => model + ":" + id;

export function clearFieldProof(client: QueryClient) {
  epochs.set(client, (epochs.get(client) ?? 0) + 1);
  client.setQueryData(cacheKey, new Map());
}

export function useProofs() {
  const { data } = useQuery<Proofs>({
    queryKey: cacheKey,
    queryFn: skipToken,
    enabled: false,
    gcTime: Infinity,
    initialData: () => new Map(),
  });
  return (model: Model, id: string) => data?.get(identity(model, id));
}

// One explicit user check per selection. A later check or save supersedes all in-flight responses.
export async function checkFields(
  client: QueryClient,
  groups: Map<Model, string[]>,
  read = verifySheetFields,
): Promise<SheetContainsResult> {
  const size=[...groups.values()].reduce((n,ids)=>n+ids.length,0);
  if(size<1 || size>25) throw Error("Choose between 1 and 25 records.");
  const epoch = (epochs.get(client) ?? 0) + 1;
  epochs.set(client, epoch);
  const pending = new Map(client.getQueryData<Proofs>(cacheKey));
  for (const [model, ids] of groups)
    for (const id of ids) {
      const k = identity(model, id);
      for (const t of pending.get(k)?.live?.targets ?? []) pending.delete(identity(t.model, t.id));
      pending.delete(k);
    }
  client.setQueryData(cacheKey, pending);
  const results = await Promise.all(
    [...groups].map(async ([entity_model, ids]) => {
      const result = await read({ entity_model, ids });
      if (
        !ids.every((id) =>
          result.items.some((item) => item.entity_model === entity_model && item.id === id && item.targets.length),
        )
      )
        throw Error("Incomplete sheet check");
      return result;
    }),
  );
  if (epochs.get(client) !== epoch) throw Error("This check was superseded. Verify again.");
  const merged = new Map(pending);
  const items: SheetContainsItem[] = [];
  for (const result of results)
    for (const live of result.items) {
      const item: SheetContainsItem = {
        id: live.id,
        entity_model: live.entity_model,
        label: live.entity_model,
        live: { ...live, checked_at: result.checked_at },
        verdict: live.outcome === "Verified" ? "found" : live.outcome === "Skipped" ? "not_expected" : "missing",
        found: [],
        expected_tabs: [],
        missing_expected_tabs: [],
        sheet_sync_hint: [],
      };
      items.push(item);
      for (const t of live.targets) merged.set(identity(t.model, t.id), { ...item, id: t.id, entity_model: t.model });
      merged.set(identity(item.entity_model, item.id), item);
    }
  while (merged.size > 300) merged.delete(merged.keys().next().value!);
  client.setQueryData(cacheKey, merged);
  return { entity_model: items[0].entity_model, checked_at: results[0].checked_at, items };
}

export function useFieldCheck(model?: Model, id?: string) {
  const client = useQueryClient();
  const proof = useProofs();
  const mutation = useMutation({ mutationFn: () => checkFields(client, new Map([[model!, [id!]]])) });
  return { ...mutation, item: model && id ? proof(model, id) : undefined };
}

export const checkTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "short", timeStyle: "medium" }) + " ET";

export function FieldProof({ live }: { live: FieldResult & { checked_at: string } }) {
  return (
    <section className="field-proof" aria-live="polite">
      <strong>
        {live.outcome} · {checkTime(live.checked_at)}
      </strong>
      {live.targets.map((target, i) => (
        <div key={i}>
          {target.workbook} → {target.tab || target.model}
          {target.rows.length > 0 && " · Row " + target.rows.join(", ")}
          <b> · {target.status}</b>
          {target.fields.length > 0 && " · " + target.fields.join(", ")}
          {target.saved && <small> · Saved write {target.saved}</small>}
        </div>
      ))}
    </section>
  );
}
