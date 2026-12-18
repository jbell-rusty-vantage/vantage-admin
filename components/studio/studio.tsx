"use client";
/* eslint-disable @next/next/no-img-element */
import { icons } from "@/components/ui/crm/icons";
import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Monitor,
  Smartphone,
  History,
  Undo2,
  Eye,
  Search,
  ImagePlus,
  ArrowLeft,
  Check,
  ChevronRight,
} from "lucide-react";
import {
  differences,
  mediaUrl,
  mergeDraft,
  type Field,
  type Media,
  type PageInfo,
  type Revision,
  type Snapshot,
  type Values,
} from "@/lib/studio";
import { message, request, ApiError } from "./client";
import { Canvas } from "./canvas";
import { Research } from "./research";

type View = Snapshot & { html: string };
type Draft = { values: Values; undo: Values[]; base: Revision };
type Mode = "Edit" | "Review" | "History" | "Preview";
const pageKey = (id: string) => ["studio", "page", id];
const describe = (r: Omit<Revision, "values">) =>
  r.revision ? "Revision " + r.revision + " · " + new Date(r.saved).toLocaleString() : "Original website";
const stamp = (p: PageInfo) => p.name + (p.partner ? "" : " · " + p.locale.toUpperCase());

export function Studio() {
  const cache = useQueryClient();
  const catalog = useQuery({
    queryKey: ["studio", "catalog"],
    queryFn: () => request<{ menu: PageInfo[]; photos: Field[] }>("catalog"),
    staleTime: Infinity,
  });
  const [id, setId] = useState("main-root");
  const query = useQuery({
    queryKey: pageKey(id),
    queryFn: () => request<View>("page/" + id),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
  const [drafts, store] = useState<Record<string, Draft>>({});
  const [key, select] = useState("");
  const [jump, locate] = useState(0);
  const [phone, mobile] = useState(false);
  const [mode, show] = useState<Mode>("Edit");
  const [search, filter] = useState("");
  const [panel, tab] = useState<"Research" | "Fields" | "Media">("Research");
  const [noteDirty, writing] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [notice, notify] = useState("");
  const [latest, conflicted] = useState<View | null>(null);
  const [resolved, resolve] = useState<string[]>([]);
  const [compare, baseline] = useState(false);
  const library = useQuery({
    queryKey: ["studio", "media"],
    queryFn: () => request<Media[]>("media"),
    enabled: panel === "Media",
    staleTime: 30000,
  });
  const view = query.data;
  const page = view?.page;
  const draft = drafts[id];
  const base = draft?.base ?? view?.current;
  const values = draft?.values ?? base?.values ?? {};
  const fields = page?.fields ?? {};
  const active = Object.hasOwn(fields, key) ? key : Object.keys(fields)[0];
  const field = fields[active];
  const value = values[active] ?? field?.original;
  const dirtyPages = Object.keys(drafts).filter((k) => {
    const { values, base } = drafts[k];
    return [...Object.keys(values), ...Object.keys(base.values)].some(
      (field) => values[field] !== base.values[field],
    );
  });
  const dirty = noteDirty || busy || dirtyPages.length > 0;
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    function leave(e: MouseEvent) {
      if (
        (e.target as HTMLElement).closest("a[href]:not([target])") &&
        !confirm("Leave Studio and discard unsaved edits?")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", leave, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", leave, true);
    };
  }, [dirty]);
  function clear() {
    fail("");
    notify("");
    conflicted(null);
    baseline(false);
    resolve([]);
  }
  function switchPage(next: string) {
    setId(next);
    select("");
    show("Edit");
    filter("");
    clear();
  }
  function replace(next: Values) {
    if (!base) return;
    store({ ...drafts, [id]: { base, values: next, undo: [...(draft?.undo ?? []).slice(-49), values] } });
    clear();
  }
  function edit(text: string, target = active) {
    const next = { ...values, [target]: text };
    if (text === fields[target].original) delete next[target];
    replace(next);
  }
  function pick(k: string, scroll = false) {
    if (busy || compare) return;
    select(k);
    if (scroll) locate((n) => n + 1);
    if (fields[k]?.kind === "image" && !noteDirty) tab("Media");
    if (fields[k]?.kind === "text" && panel === "Media") tab("Research");
  }
  function reset() {
    const next = { ...drafts };
    delete next[id];
    store(next);
    clear();
    show("Edit");
  }
  const menu = catalog.data?.menu ?? [];
  const changes = page && base ? differences(page, base.values, values) : [];
  const merge = latest && page && base ? mergeDraft(page, base.values, values, latest.current.values) : null;
  const allChanges = [...new Set([...changes, ...(merge?.collisions ?? [])])];
  async function save() {
    if (!view || !base || !page) return;
    wait(true);
    clear();
    try {
      const saved = await request<Revision>("page/" + id, {
        version: page.version,
        expected: base.revision,
        values,
      });
      const fresh = await request<View>("page/" + id);
      if (fresh.current.revision !== saved.revision || differences(page, values, fresh.current.values).length) {
        conflicted(fresh);
        fail("The latest revision differs. Review again.");
        return;
      }
      cache.setQueryData(pageKey(id), fresh);
      reset();
      notify("Verified revision " + saved.revision + " · Saved in Studio");
    } catch (e) {
      fail(message(e));
      if (e instanceof ApiError && e.status === 409) {
        try {
          conflicted(await request<View>("page/" + id));
        } catch {
          fail("Could not load the newer revision. Retry to compare.");
        }
      }
    } finally {
      wait(false);
    }
  }
  async function restore(n: number) {
    wait(true);
    clear();
    try {
      const previous = await request<Revision>("page/" + id + "/" + n);
      replace(previous.values);
      show("Review");
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  async function upload(file: File) {
    if (file.size > 2097152) {
      fail("Choose a photo up to 2 MB.");
      return;
    }
    wait(true);
    clear();
    try {
      const media = await request<Media>("media?name=" + encodeURIComponent(file.name), file);
      edit(mediaUrl(media.id));
      void library.refetch();
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  function display(k: string, map: Values) {
    const v = map[k] ?? fields[k].original;
    return fields[k].kind === "image" ? <img src={v} alt={fields[k].label} /> : v || "Empty";
  }
  const preview = mode === "Preview";
  const editing = mode === "Edit";
  const locked = busy || !!latest;
  const media = [
    ...(library.data ?? []).map((m) => ({ original: mediaUrl(m.id), label: m.name })),
    ...(catalog.data?.photos ?? []),
  ];
  return (
    <div className="ws">
      <div className="ws-header">
        <div>
          <h1>Website Studio</h1>
          <span>Owner preview · Saves stay in Studio. Live websites are unchanged.</span>
        </div>
        <div className="ws-row">
          {!editing && (
            <button
              disabled={busy}
              onClick={() => {
                show("Edit");
                clear();
              }}
            >
              <ArrowLeft />
              Back to editor
            </button>
          )}
          {editing && (
            <>
              <button
                disabled={busy || !page}
                onClick={() => {
                  clear();
                  show("History");
                }}
              >
                <History />
                History
              </button>
              <button
                className="primary"
                disabled={!changes.length || busy}
                onClick={() => {
                  clear();
                  show("Review");
                }}
              >
                Review changes{changes.length ? " · " + changes.length : ""}
                <ChevronRight />
              </button>
            </>
          )}
        </div>
      </div>
      <div className="ws-bar">
        <select
          aria-label="Website and page"
          value={id}
          disabled={locked}
          onChange={(e) => switchPage(e.target.value)}
        >
          {[false, true].map((partner) => (
            <optgroup key={String(partner)} label={partner ? "Landing pages" : "Main site"}>
              {menu
                .filter(
                  (p) =>
                    !!p.partner === partner && (p.locale === "en" || p.id === id || dirtyPages.includes(p.id)),
                )
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {partner ? "Landing · " : "Main · "}
                    {p.name}
                    {p.locale === "es" ? " · ES" : ""}
                    {dirtyPages.includes(p.id) ? " •" : ""}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <select
          aria-label="Language"
          disabled={locked || !!page?.partner}
          value={id}
          onChange={(e) => switchPage(e.target.value)}
        >
          {menu
            .filter((p) => p.name === page?.name)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.locale === "en" ? "EN" : "ES"}
              </option>
            ))}
        </select>
        {editing || preview ? (
          <>
            <div className="ws-row">
              <button aria-label="Desktop" aria-pressed={!phone} onClick={() => mobile(false)}>
                <Monitor />
              </button>
              <button aria-label="Phone" aria-pressed={phone} onClick={() => mobile(true)}>
                <Smartphone />
              </button>
            </div>
            {editing && (
              <button
                disabled={!draft?.undo.length || busy}
                onClick={() => {
                  store({
                    ...drafts,
                    [id]: { ...draft, values: draft.undo.at(-1)!, undo: draft.undo.slice(0, -1) },
                  });
                  clear();
                }}
              >
                <Undo2 />
                Undo
              </button>
            )}
            {editing && (
              <button disabled={busy} onClick={() => show("Preview")}>
                <Eye />
                Preview
              </button>
            )}
            {changes.length > 0 && (
              <button disabled={busy} aria-pressed={compare} onClick={() => baseline(!compare)}>
                {compare ? "Show draft" : "Show saved"}
              </button>
            )}
          </>
        ) : null}
        <small>
          {base ? "Revision " + base.revision : ""}
          {dirtyPages.length
            ? " · " + dirtyPages.length + " unsaved page" + (dirtyPages.length === 1 ? "" : "s")
            : ""}
        </small>
      </div>
      {(query.error || catalog.error) && (
        <p role="alert">
          {message(query.error ?? catalog.error)}{" "}
          <button
            onClick={() => {
              void query.refetch();
              void catalog.refetch();
            }}
          >
            Retry
          </button>
        </p>
      )}
      {query.isPending && <p role="status">Loading page…</p>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <div className={"ws-grid" + (preview ? " wide" : "")}>
        <div className="ws-left">
          {view && page && base && (
            <>
              {(editing || preview) && (
                <>
                  <div className="ws-caption">
                    <strong>
                      {page.partner
                        ? page.id === "landing-top10"
                          ? "vantagemoves.com"
                          : "vantagequotes.com"
                        : "vantagehomemovers.com"}
                      {page.path}
                    </strong>
                    <a target="_blank" rel="noopener" href={"/studio/view/" + id + "?revision=" + base.revision}>
                      Open saved ↗
                    </a>
                    <span>{compare ? "Saved version" : editing ? "Select text or a photo" : "Draft preview"}</span>
                  </div>
                  <Canvas
                    key={id}
                    html={view.html}
                    page={page}
                    phone={phone}
                    clean={preview || compare}
                    values={compare ? base.values : values}
                    selected={active}
                    select={pick}
                    jump={jump}
                  />
                </>
              )}
              {mode === "History" && (
                <div className="ws-sheet">
                  <h2>Preview history · {stamp(page)}</h2>
                  <p>Restore opens a draft for review. The last 50 saves and the original are available.</p>
                  {[
                    ...view.history,
                    { revision: 0, author: "Website source", saved: "", version: page.version },
                  ].map((r) => (
                    <article key={r.revision} className="ws-row">
                      <div>
                        <strong>{describe(r)}</strong>
                        <p>{r.author}</p>
                      </div>
                      {r.revision === base.revision ? (
                        <small>Current</small>
                      ) : (
                        <button disabled={busy} onClick={() => void restore(r.revision)}>
                          Restore as draft
                        </button>
                      )}
                    </article>
                  ))}
                  <button
                    disabled={busy || !!changes.length}
                    onClick={() => {
                      reset();
                      void query.refetch();
                    }}
                  >
                    Refresh history
                  </button>
                </div>
              )}
              {mode === "Review" && (
                <div className="ws-sheet">
                  <h2>Review changes · {stamp(page)}</h2>
                  <p>Only this page and language will change. Research stays private.</p>
                  {allChanges.map((k) => (
                    <article key={k}>
                      <strong>{fields[k].label}</strong>
                      <div className="ws-pair">
                        <div>
                          <small>Saved · r{base.revision}</small>
                          <section>{display(k, base.values)}</section>
                        </div>
                        <div>
                          <small>Draft</small>
                          <section>{display(k, values)}</section>
                        </div>
                      </div>
                      {latest && merge?.collisions.includes(k) && (
                        <div>
                          <small>Newer · r{latest.current.revision}</small>
                          <section>{display(k, latest.current.values)}</section>
                          <button disabled={resolved.includes(k)} onClick={() => resolve([...resolved, k])}>
                            Keep mine
                          </button>
                          <button
                            disabled={resolved.includes(k)}
                            onClick={() => {
                              const next = { ...values };
                              if (k in latest.current.values) next[k] = latest.current.values[k];
                              else delete next[k];
                              store({ ...drafts, [id]: { ...draft, values: next } });
                              resolve([...resolved, k]);
                            }}
                          >
                            Use newer
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                  {!allChanges.length && <p>This draft matches the saved version.</p>}
                  <div className="ws-row">
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (confirm("Discard this page’s draft?")) reset();
                      }}
                    >
                      Discard draft
                    </button>
                    {latest && merge ? (
                      <button
                        className="primary"
                        disabled={merge.collisions.some((k) => !resolved.includes(k))}
                        onClick={() => {
                          cache.setQueryData(pageKey(id), latest);
                          store({ ...drafts, [id]: { base: latest.current, values: merge.values, undo: [] } });
                          clear();
                          notify("Merged with the latest save. Review before saving.");
                        }}
                      >
                        Merge and review
                      </button>
                    ) : (
                      <button className="primary" disabled={busy || !changes.length} onClick={() => void save()}>
                        <Check />
                        {busy ? "Verifying…" : "Save preview"}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        <aside hidden={preview}>
          {field && editing && (
            <fieldset disabled={busy || compare} className="ws-editor">
              <div className="ws-row">
                <strong>{field.label}</strong>
                <button disabled={value === field.original} onClick={() => edit(field.original)}>
                  Reset original
                </button>
              </div>
              {field.kind === "text" ? (
                <textarea
                  rows={value.length > 140 ? 5 : 3}
                  maxLength={5000}
                  aria-label="Selected copy"
                  value={value}
                  onChange={(e) => edit(e.target.value)}
                />
              ) : (
                <>
                  <img className="ws-current" src={value} alt={field.label} />
                  {fields[active + ".alt"] ? (
                    <label>
                      Image description
                      <input
                        value={values[active + ".alt"] ?? fields[active + ".alt"].original}
                        onChange={(e) => edit(e.target.value, active + ".alt")}
                      />
                    </label>
                  ) : (
                    <small>Decorative image</small>
                  )}
                </>
              )}
              {["title", "description"].includes(active) && (
                <small>Search metadata · {value.length} characters</small>
              )}
              {changes.includes(active) && (
                <details>
                  <summary>Saved version</summary>
                  {display(active, base!.values)}
                </details>
              )}
            </fieldset>
          )}
          <div className="ws-tabs">
            {(["Research", "Fields", "Media"] as const).map((t) => (
              <button key={t} aria-pressed={t === panel} onClick={() => tab(t)}>
                {t === "Research" && <icons.research aria-hidden="true" />}
                {t}
              </button>
            ))}
          </div>
          <div className="ws-panel" hidden={panel !== "Research"}>
            <Research
              onDirty={writing}
              disable={!editing || busy || compare || field?.kind !== "text"}
              apply={edit}
            />
          </div>
          {panel === "Fields" && (
            <div className="ws-panel">
              <div className="ws-find">
                <Search />
                <input
                  aria-label="Search fields"
                  placeholder="Find copy, photo or search title"
                  value={search}
                  onChange={(e) => filter(e.target.value)}
                />
              </div>
              {Object.entries(fields)
                .filter(([k, f]) =>
                  (f.label + " " + f.original + " " + (values[k] ?? ""))
                    .toLowerCase()
                    .includes(search.toLowerCase()),
                )
                .map(([k, f]) => (
                  <button
                    key={k}
                    className="ws-item"
                    aria-pressed={k === active}
                    disabled={locked}
                    onClick={() => {
                      show("Edit");
                      baseline(false);
                      pick(k, true);
                    }}
                  >
                    <small>
                      {f.label}
                      {changes.includes(k) ? " •" : ""}
                    </small>
                    {f.kind === "text" ? (values[k] ?? f.original).slice(0, 95) : f.source?.split("/").pop()}
                  </button>
                ))}
            </div>
          )}
          {panel === "Media" && (
            <div className="ws-panel">
              <select
                aria-label="Photo placement"
                disabled={locked}
                value={field?.kind === "image" ? active : ""}
                onChange={(e) => {
                  show("Edit");
                  baseline(false);
                  pick(e.target.value, true);
                }}
              >
                <option disabled value="">
                  Choose a photo to replace
                </option>
                {Object.entries(fields)
                  .filter(([, f]) => f.kind === "image")
                  .map(([k, f]) => (
                    <option key={k} value={k}>
                      {f.label} · {f.source?.split("/").pop()}
                    </option>
                  ))}
              </select>
              <fieldset disabled={!editing || compare || busy || field?.kind !== "image"}>
                <label className="ws-upload">
                  <ImagePlus />
                  Upload to library
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void upload(f);
                      e.target.value = "";
                    }}
                  />
                </label>
                <small>
                  PNG, JPG or WebP · 2 MB max. Uploads remain in the library even if you discard the draft.
                </small>
                {library.error && <p role="alert">{message(library.error)}</p>}
                <div className="ws-gallery">
                  {media.map((m) => (
                    <button key={m.original} aria-pressed={value === m.original} onClick={() => edit(m.original)}>
                      <img loading="lazy" src={m.original} alt={m.label} />
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
