import { z } from "zod";
import manifest from "./generated/manifest.json";
import styles from "./generated/styles.json";
import layouts from "./generated/layouts.json";
import type { Page, PageInfo } from "@/lib/studio";
import { StudioError } from "./error";

const layoutSchema = z.object({
  name: z.string(),
  id: z.string(),
  path: z.string(),
  locale: z.enum(["en", "es"]),
  partner: z.boolean().optional(),
  version: z.string(),
  fields: z.record(
    z.string(),
    z.object({
      kind: z.enum(["text", "image"]),
      label: z.string(),
      original: z.string(),
      source: z.string().optional(),
    }),
  ),
});
export const pages: Page[] = z.array(layoutSchema).parse(manifest);
export const menu: PageInfo[] = pages.map(({ name, path, id, locale, partner, version }) => ({
  name,
  path,
  id,
  locale,
  partner,
  version,
}));
export const photos = [
  ...new Map(
    pages
      .flatMap((p) => Object.values(p.fields))
      .filter((f) => f.source)
      .map((f) => [f.original, f]),
  ).values(),
];
export function pageById(id: string) {
  const page = pages.find((p) => p.id === id);
  if (!page) throw new StudioError(404, "Page unavailable.");
  return page;
}

// Only source-controlled markup enters srcDoc. All later edits use textContent or a validated image path.
export function replica(page: Page) {
  const { style, body, htmlClass } = layouts[page.id as keyof typeof layouts];
  return `<!doctype html><html lang="${page.locale}" class="${htmlClass}"><head>
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
 <style>${styles[style as keyof typeof styles]}
 body,body [class*="className"]{font-family:Arial,sans-serif!important}
 html {--font-head:Arial,sans-serif!important;--font-body:Arial,sans-serif!important;--font-display:Arial,sans-serif!important}
 .reveal {opacity:1!important; transform:none!important}
 *{animation:none!important;transition:none!important;scroll-behavior:auto!important}
 html:not(.clean) [data-field]{cursor:pointer;pointer-events:auto;scroll-margin:100px}
 html:not(.clean) [data-field]:is(:hover,:focus-visible,.chosen){outline:2px solid #28c7fa;outline-offset:3px;border-radius:3px;background-color:#2199f42b}
 html:not(.clean) img.chosen {outline-offset:-4px}
 a,button,form,input{cursor:default!important}
 </style></head>${body}</html>`;
}
