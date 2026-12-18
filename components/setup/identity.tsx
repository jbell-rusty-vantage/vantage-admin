"use client";

import Image from "next/image";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { registryRequestJson } from "@/lib/api/registryRequest";
import { Panel } from "../workspaces/shared";

const path = "api/v1/admin/operations-registry/identities";
const queryKey = ["operations-registry", "identities"];
type Kind = "agent" | "source_company";
type Identity = { kind: Kind; id: string; slug?: string; name: string; ref: string | null };
function useDirectory() {
  return useQuery({ queryKey, queryFn: () => registryRequestJson<{ items: Identity[] }>(path), retry: false });
}

function Picture({ name, src }: { name: string; src?: string | null }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
  return src ? (
    <Image alt="" width={36} height={36} className="ws-portrait" unoptimized src={"data:image/jpeg;base64," + src} />
  ) : (
    <span className="ws-portrait" aria-hidden="true">
      {initials}
    </span>
  );
}

export function IdentityLabel({
  kind,
  id,
  name,
  hideName = false,
}: {
  kind: Kind;
  id: string;
  name: string;
  hideName?: boolean;
}) {
  const q = useDirectory();
  const record = q.data?.items.find((r) => r.kind === kind && (r.id === id || (kind === "source_company" && r.slug === id)));
  const image = useQuery({
    queryKey: ["registry-image", kind, id, record?.ref],
    enabled: !!record?.ref,
    queryFn: () => registryRequestJson<{ jpeg: string | null }>(path + "?kind=" + kind + "&id=" + record!.id),
    retry: false,
  });
  return (
    <span className="ws-identity">
      <Picture name={name} src={image.data?.jpeg} />
      {!hideName && <span>{name}</span>}
    </span>
  );
}

async function thumbnail(file: File) {
  if (file.size > 5000000 || !["image/webp", "image/png", "image/jpeg"].includes(file.type))
    throw Error("Choose a JPEG, PNG or WebP under 5 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 160;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 160, 160);
    const scale = 160 / Math.max(bitmap.width, bitmap.height);
    const w = bitmap.width * scale,
      h = bitmap.height * scale;
    ctx.drawImage(bitmap, (160 - w) / 2, (160 - h) / 2, w, h);
    return canvas.toDataURL("image/jpeg", 0.86).split(",")[1];
  } finally {
    bitmap.close();
  }
}

export function IdentityPicker({ kind }: { kind: Kind }) {
  const query = useDirectory();
  const [id, select] = useState("");
  const records = query.data?.items.filter((r) => r.kind === kind) ?? [];
  const record = records.find((r) => r.id === id) ?? records[0];
  const agent = kind === "agent";
  return (
    <Panel title={agent ? "Agent portrait" : "Company logo"}>
      <small>
        {agent ? "Choose a portrait for an active agent." : "One logo covers all form and call feeds for this company."}
      </small>
      {query.isError ? (
        <p role="alert">Identity directory unavailable.</p>
      ) : query.isPending ? (
        "Loading…"
      ) : !record ? (
        "No eligible records."
      ) : (
        <IdentityEditor key={record.id} record={record} records={records} select={select} />
      )}
    </Panel>
  );
}

function IdentityEditor({ record, records, select }: { record: Identity; records: Identity[]; select: (id: string) => void }) {
  const client = useQueryClient();
  const [draft, set] = useState<{ jpeg: string | null; previous: string | null } | null>(null);
  const [error, fail] = useState("");
  const [loading, wait] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      registryRequestJson<{ ref: string | null }>(path, {
        method: "PATCH",
        body: JSON.stringify({ kind: record.kind, id: record.id, ...draft }),
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["operations-registry"] });
      set(null);
    },
    onError: () =>
      fail("Couldn’t save. Your change is still here. If the image changed elsewhere, cancel and reload before trying again."),
  });
  const busy = save.isPending || loading;
  return (
    <div className="ws-stack">
      <div className="ws-tools">
        <IdentityLabel {...record} hideName />
        <select
          aria-label={record.kind === "agent" ? "Active agent" : "Source company"}
          value={record.id}
          disabled={busy || !!draft}
          onChange={(e) => select(e.target.value)}
        >
          {records.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <label className="crm-button ws-upload">
          Choose image
          <input
            type="file"
            disabled={busy}
            accept="image/png,image/jpeg,image/webp"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              fail("");
              wait(true);
              save.reset();
              try {
                set({ jpeg: await thumbnail(file), previous: record.ref });
              } catch {
                fail("Choose a readable JPEG, PNG or WebP under 5 MB.");
              } finally {
                wait(false);
              }
            }}
          />
        </label>
        {record.ref && (
          <button
            type="button"
            disabled={busy}
            className="crm-link"
            onClick={() => {
              fail("");
              save.reset();
              set({ jpeg: null, previous: record.ref });
            }}
          >
            Use initials
          </button>
        )}
      </div>
      {draft && (
        <div className="ws-tools">
          <Picture name={record.name} src={draft.jpeg} />
          <b>
            Review {draft.jpeg ? "new image" : "initials"} for {record.name}
          </b>
          <button
            className="crm-button"
            disabled={busy}
            onClick={() => {
              set(null);
              fail("");
              void client.invalidateQueries({ queryKey });
            }}
          >
            Cancel
          </button>
          <button
            className="crm-button crm-button--primary"
            disabled={busy}
            onClick={() => {
              fail("");
              save.mutate();
            }}
          >
            {busy ? "Saving…" : "Save change"}
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {save.isSuccess && !draft && <p role="status">Appearance saved.</p>}
    </div>
  );
}
