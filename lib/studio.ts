import { z } from "zod";

export type Field = { label: string; kind: string; original: string; source?: string };
export type PageInfo = {
  id: string;
  name: string;
  path: string;
  locale: string;
  partner?: boolean;
  version: string;
};
export type Page = PageInfo & { fields: Record<string, Field> };
export type Values = Record<string, string>;
export type Revision = { revision: number; author: string; saved: string; values: Values; version: string };
export type Snapshot = { page: Page; current: Revision; history: Omit<Revision, "values">[] };
export type Media = { id: string; name: string; width: number; height: number };
export const mediaUrl = (id: string) => "/api/studio/media/" + id;

const text = z.string().trim();
export const observation = z.strictObject({
  id: z.uuid(),
  kind: z.enum(["Keyword", "Competitor"]),
  topic: text.min(1).max(180),
  market: text.max(100),
  date: z.iso.date(),
  source: text.max(500),
  url: z
    .union([z.literal(""), z.url({ protocol: /^https?$/ })])
    .refine((v) => !v || (!new URL(v).username && !new URL(v).password && v.length <= 1500)),
  volume: z.number().int().nonnegative().nullable(),
  rank: z.number().int().positive().nullable(),
  notes: text.max(5000),
  wording: text.max(500),
});
export type Observation = z.infer<typeof observation>;
export type Library = { revision: number; entries: Observation[] };
export const researchChange = z.strictObject({
  expected: z.int().nonnegative(),
  entry: z.union([observation, z.uuid()]),
});
export function changeLibrary(previous: Library, entry: Observation | string): Library {
  const id = typeof entry === "string" ? entry : entry.id;
  const entries = previous.entries.filter((row) => row.id !== id);
  if (typeof entry !== "string") entries.unshift(entry);
  return { revision: previous.revision + 1, entries };
}

export function differences(page: Page, a: Values, b: Values) {
  return Object.keys(page.fields).filter(
    (key) => (a[key] ?? page.fields[key].original) !== (b[key] ?? page.fields[key].original),
  );
}
export function mergeDraft(page: Page, base: Values, draft: Values, latest: Values) {
  const values = { ...latest };
  const collisions: string[] = [];
  for (const key of differences(page, base, draft)) {
    if (latest[key] !== base[key] && latest[key] !== draft[key]) collisions.push(key);
    if (draft[key] === undefined) delete values[key];
    else values[key] = draft[key];
  }
  return { values, collisions };
}
