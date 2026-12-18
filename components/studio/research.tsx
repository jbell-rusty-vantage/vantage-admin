import { CompetitorMark } from "./competitor-mark";
import { icons } from "@/components/ui/crm/icons";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, ExternalLink, ArrowUpLeft } from "lucide-react";
import { observation, type Library, type Observation } from "@/lib/studio";
import { message, request } from "./client";

function blank(): Observation {
  return {
    kind: "Keyword",
    topic: "",
    market: "",
    date: new Date().toLocaleDateString("sv-SE"),
    source: "",
    url: "",
    volume: null,
    rank: null,
    notes: "",
    wording: "",
    id: crypto.randomUUID(),
  };
}
const queryKey = ["studio", "research"];
export function Research({
  apply,
  disable,
  onDirty,
}: {
  apply: (value: string) => void;
  disable: boolean;
  onDirty: (dirty: boolean) => void;
}) {
  const cache = useQueryClient();
  const library = useQuery({
    queryKey,
    queryFn: () => request<Library>("research"),
    staleTime: Infinity,
    retry: false,
  });
  const [filter, setFilter] = useState("All");
  const [needle, search] = useState("");
  const [edit, set] = useState<Observation | null>(null);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [pinned, pin] = useState<string[]>([]);
  const [expected, expect] = useState(0);
  function open(entry: Observation | null) {
    set(entry);
    onDirty(!!entry);
    fail("");
    expect(library.data?.revision ?? 0);
  }
  async function save(entry: Observation | string) {
    wait(true);
    fail("");
    try {
      const next = await request<Library>("research", { entry, expected });
      cache.setQueryData(queryKey, next);
      open(null);
      search("");
      setFilter("All");
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  const rows = (library.data?.entries ?? [])
    .filter(
      (row) =>
        pinned.includes(row.id) ||
        ((filter === "All" || filter === row.kind) &&
          [row.topic, row.notes, row.market, row.source, row.wording, row.url]
            .join(" ")
            .toLowerCase()
            .includes(needle.trim().toLowerCase())),
    )
    .sort((a, b) => Number(pinned.includes(b.id)) - Number(pinned.includes(a.id)));
  if (edit)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const result = observation.safeParse(edit);
          if (result.success) void save(result.data);
          else fail(result.error.issues.map((i) => i.path.join(" ") + " — " + i.message).join(" · "));
        }}
      >
        <fieldset disabled={busy}>
          <div className="ws-row">
            <strong>Research note</strong>
            <button type="button" onClick={() => open(null)}>
              Cancel
            </button>
          </div>
          <label>
            Type
            <select
              value={edit.kind}
              onChange={(e) => set({ ...edit, kind: e.target.value as Observation["kind"] })}
            >
              <option>Keyword</option>
              <option>Competitor</option>
            </select>
          </label>
          <label>
            {edit.kind === "Keyword" ? "Search query" : "Competitor or domain"}
            <input required value={edit.topic} onChange={(e) => set({ ...edit, topic: e.target.value })} />
          </label>
          <div className="ws-pair">
            <label>
              Market
              <input
                value={edit.market}
                placeholder="US · EN"
                onChange={(e) => set({ ...edit, market: e.target.value })}
              />
            </label>
            <label>
              Observed
              <input
                type="date"
                required
                value={edit.date}
                onChange={(e) => set({ ...edit, date: e.target.value })}
              />
            </label>
          </div>
          <div className="ws-pair">
            {(["volume", "rank"] as const).map((key) => (
              <label key={key}>
                {key === "volume" ? "Monthly volume" : "Search position"}
                <input
                  type="number"
                  min={key === "rank" ? 1 : 0}
                  value={edit[key] ?? ""}
                  onChange={(e) => set({ ...edit, [key]: e.target.value === "" ? null : e.target.valueAsNumber })}
                />
              </label>
            ))}
          </div>
          <label>
            Source
            <input value={edit.source} onChange={(e) => set({ ...edit, source: e.target.value })} />
          </label>
          <label>
            Source URL
            <input
              type="url"
              placeholder="https://"
              value={edit.url}
              onChange={(e) => set({ ...edit, url: e.target.value })}
            />
          </label>
          <label>
            Findings
            <textarea rows={4} value={edit.notes} onChange={(e) => set({ ...edit, notes: e.target.value })} />
          </label>
          <label>
            Wording to try
            <textarea rows={2} value={edit.wording} onChange={(e) => set({ ...edit, wording: e.target.value })} />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="ws-row">
            <button className="primary">Save note</button>
            {library.data?.entries.some((row) => row.id === edit.id) && (
              <button
                type="button"
                onClick={() => {
                  if (confirm("Remove this research note from the shared library?")) void save(edit.id);
                }}
              >
                Remove
              </button>
            )}
          </div>
          {error && (
            <button
              type="button"
              onClick={() => {
                open(null);
                void library.refetch();
              }}
            >
              Discard and reload library
            </button>
          )}
        </fieldset>
      </form>
    );
  return (
    <>
      <div className="ws-row">
        <strong>Research library</strong>
        <button onClick={() => open(blank())} disabled={!library.data}>
          <Plus />
          Add note
        </button>
      </div>
      <div className="ws-find">
        <Search />
        <input
          placeholder="Find research…"
          aria-label="Search research"
          value={needle}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <div className="ws-row">
        {["All", "Keyword", "Competitor"].map((label) => (
          <button key={label} aria-pressed={filter === label} onClick={() => setFilter(label)}>
            {label}
          </button>
        ))}
        <button onClick={() => void library.refetch()}>Refresh</button>
      </div>
      {library.error ? (
        <p role="alert">{message(library.error)}</p>
      ) : library.isPending ? (
        <p>Loading research…</p>
      ) : !rows.length ? (
        <p>
          {library.data.entries.length
            ? "No matching research."
            : "Add a keyword or competitor finding. Pin notes to keep them beside your copy as you change pages."}
        </p>
      ) : null}
      {rows.map((row) => (
        <article key={row.id} className="ws-note">
          <div className="ws-row">
            <small>
              {row.kind} · {row.date}
            </small>
            <button
              aria-pressed={pinned.includes(row.id)}
              onClick={() =>
                pin((prev) => (prev.includes(row.id) ? prev.filter((id) => id !== row.id) : [...prev, row.id]))
              }
            >
              <icons.pin size={16} aria-hidden="true" />
              {pinned.includes(row.id) ? "Unpin" : "Pin"}
            </button>
          </div>
          <h3>{row.kind === "Competitor" && <CompetitorMark topic={row.topic} />}{row.topic}</h3>
          <small>
            {[
              row.market,
              row.volume !== null ? row.volume.toLocaleString() + " / month" : "",
              row.rank !== null ? "Position " + row.rank : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
          <p>{row.notes}</p>
          {row.url ? (
            <a href={row.url} target="_blank" rel="noreferrer">
              {row.source || new URL(row.url).hostname} <ExternalLink />
            </a>
          ) : (
            <small>{row.source}</small>
          )}
          {row.wording && <blockquote>{row.wording}</blockquote>}
          <div className="ws-row">
            <button onClick={() => open(row)}>Edit note</button>
            {row.wording && (
              <button disabled={disable} onClick={() => apply(row.wording)}>
                <ArrowUpLeft />
                Try wording
              </button>
            )}
          </div>
        </article>
      ))}
    </>
  );
}
