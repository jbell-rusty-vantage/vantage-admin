/** Run against local, disconnected Next previews. See docs/website-studio.md. */
import { chromium } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import sharp from "sharp";

const main = "../main-site-optimization-worktree/apps/main-site";
const partners = "../vantage-movers-clients/apps/clients";
const catalog = JSON.parse(readFileSync(main + "/src/content/cms/catalog.json", "utf8"));
const paths = [
  ["Home", "/", "/es"],
  ["Services", "/services", "/es/servicios"],
  ["Resources", "/resources", "/es/recursos"],
  ["Destinations", "/locations", "/es/destinos"],
  ["Moving routes", "/moving-routes", "/es/rutas"],
  ["Contact", "/contact", "/es/contacto"],
];
const services = readFileSync(main + "/src/content/editorial/services.ts", "utf8");
for (const [, id, en, es] of services.matchAll(
  /service\("en", "([^"]+)", "([^"]+)"[\s\S]*?service\("es", "\1", "([^"]+)"/g,
))
  paths.push([
    id.replaceAll("-", " ").replace(/^./, (c) => c.toUpperCase()),
    "/services/" + en,
    "/es/servicios/" + es,
  ]);
const pages = paths.flatMap(([name, en, es]) => [
  { name, path: en, locale: "en" },
  { name, path: es, locale: "es" },
]);
for (const [name, path] of [
  ["Top10", "/top10"],
  ["TBM", "/tbm"],
  ["TBM Prime", "/tbm-primes"],
  ["GetMovers", "/getmovers"],
  ["Vantage Quotes", "/"],
])
  pages.push({ name, path, locale: "en", partner: true });

const hash = (data) => createHash("sha256").update(data).digest("hex").slice(0, 16);
const out = "server/studio/generated/";
mkdirSync(out, { recursive: true });
mkdirSync("public/studio", { recursive: true });
const assets = new Map(),
  layouts = {},
  styles = {},
  manifest = [];
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const page of pages) {
    const site = page.partner ? "landing" : "main";
    const origin = "http://127.0.0.1:" + (page.partner ? 3582 : 3581);
    const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await tab.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(origin + "/") && ["document", "stylesheet", "script"].includes(r.request().resourceType())
        ? r.continue()
        : r.abort(),
    );
    const response = await tab.goto(origin + page.path, { waitUntil: "load", timeout: 90000 });
    if (!response.ok()) throw Error(page.path + " returned " + response.status());
    await tab.locator("h1").first().waitFor();
    const result = await tab.evaluate(() => {
      const css = Array.from(document.styleSheets)
        .flatMap((sheet) => Array.from(sheet.cssRules, (r) => r.cssText))
        .join("\n");
      const body = document.body.cloneNode(true);
      body
        .querySelectorAll(
          "script,style,link,noscript,template,iframe,object,embed,nextjs-portal,video,audio,source,canvas,dialog,[hidden],meta,base,svg foreignObject",
        )
        .forEach((el) => el.remove());
      const fields = [];
      const root = body.querySelector("main") || body;
      const skip =
        "form,#reviews,#testimonials,.arrival__offer,footer,header,nav,svg,button,select,textarea,summary a,[role=dialog],[role=alert],#quote,[aria-hidden=true],a[href^='tel:'],a[href^='mailto:']";
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const node of nodes) {
        const el = node.parentElement;
        const value = node.textContent.trim();
        if (
          !el ||
          el.closest(skip) ||
          /hover to preview|broker disclosure|subject to eligibility|pricing varies|precios varían/i.test(value) ||
          !/\p{L}{2}/u.test(value) ||
          /@|https?:|www\.|[0-9]{3}[) .-]+[0-9]{3}|consent|privacy|terms of|licen[sc]|USDOT|FMCSA|copyright|^Vantage (Home )?Movers$|términos|privacidad/i.test(
            value,
          )
        )
          continue;
        const span = document.createElement("span");
        span.dataset.slot = String(fields.length);
        span.textContent = value;
        fields.push({
          value,
          kind: "text",
          label: el.closest("h1")
            ? "Headline"
            : el.closest("h2,h3,h4")
              ? "Heading"
              : el.closest("a")
                ? "Link label"
                : "Copy",
        });
        node.replaceWith(node.textContent.match(/^\s*/)[0], span, node.textContent.match(/\s*$/)[0]);
      }
      const images = [];
      for (const img of body.querySelectorAll("img")) {
        const url = new URL(img.src, location.href);
        const value = url.searchParams.get("url") || url.pathname;
        if (!/^\/[^/]/.test(value)) {
          img.remove();
          continue;
        }
        if (
          root.contains(img) &&
          /\.(png|webp|jpe?g)$/i.test(value) &&
          !/logo|icon|badge|award|partner|flag|star|trust|rating|bbb/i.test(value) &&
          !img.closest("form,nav,header,footer,#quote")
        ) {
          img.dataset.slot = String(fields.length);
          fields.push({
            value,
            kind: "image",
            alt: img.alt,
            label: img.alt || (fields.some((f) => f.kind === "image") ? "Photo" : "Hero photo"),
          });
        }
        img.setAttribute("src", "STUDIO_FILE_" + images.length + "_");
        images.push(value);
      }
      for (const el of [body, ...body.querySelectorAll("*")]) {
        for (const a of [...el.attributes]) {
          if (
            /^(on|data-(?!slot)|href|xlink:|action|formaction|srcset|ping|target|autofocus|autoplay|contenteditable|poster|nonce|integrity|srcdoc)/i.test(
              a.name,
            ) ||
            (a.name === "src" && el.tagName !== "IMG") ||
            /url\s*\(/i.test(a.value)
          )
            el.removeAttribute(a.name);
        }
        if (el.matches("button,input,select,textarea")) el.disabled = true;
        if (el.matches("a,button,input,select,textarea,[tabindex]")) el.tabIndex = -1;
      }
      return {
        fields,
        images,
        css,
        body: body.outerHTML,
        htmlClass: document.documentElement.className,
        title: document.title,
        description: document.querySelector('meta[name="description"]')?.content,
      };
    });
    await tab.close();
    const id = site + page.path.replaceAll("/", "-") + (page.path === "/" ? "root" : "");
    const fields = {};
    for (const [i, file] of result.images.entries()) {
      const dir = resolve(page.partner ? partners : main, "public");
      const source = resolve(dir, decodeURIComponent(file.slice(1)));
      if (!source.startsWith(dir + sep)) throw Error(file);
      if (!assets.has(source)) {
        const bytes = await sharp(readFileSync(source), { density: 120 })
          .resize({ width: 1440, withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer();
        const url = "/studio/" + hash(bytes) + ".webp";
        writeFileSync("public" + url, bytes);
        assets.set(source, url);
      }
      result.body = result.body.replace("STUDIO_FILE_" + i + "_", assets.get(source));
    }
    const seen = new Map();
    result.fields.forEach(({ value, kind, label, alt }, i) => {
      const matches = catalog.filter(
        (f) =>
          !page.partner &&
          f.kind === kind &&
          f.defaultValue === value &&
          [page.locale, "shared"].includes(f.locale),
      );
      const sourceKey = matches.length === 1 ? matches[0].key : undefined;
      const fingerprint = hash(kind + "|" + value);
      const count = seen.get(fingerprint) || 0;
      seen.set(fingerprint, count + 1);
      const key = sourceKey || kind + "." + fingerprint + "." + count;
      const original =
        kind === "image"
          ? assets.get(resolve(page.partner ? partners : main, "public", decodeURIComponent(value.slice(1))))
          : value;
      fields[key] = { kind, label, original, ...(kind === "image" ? { source: value } : {}) };
      if (alt) fields[key + ".alt"] = { kind: "text", label: "Image description", original: alt };
      result.body = result.body.replace('data-slot="' + i + '"', 'data-field="' + key + '"');
    });
    for (const [key, label] of [
      ["title", "Search title"],
      ["description", "Search description"],
    ])
      fields[key] = { kind: "text", label, original: result[key] ?? "" };
    const css = result.css
      .replace(/@font-face\s*\{[^}]*\}/gi, "")
      .replace(/url\([^)]*\)/gi, "none")
      .replace(/@import[^;]+;/gi, "");
    const style = hash(css);
    styles[style] = css;
    layouts[id] = { htmlClass: result.htmlClass, body: result.body, style };
    manifest.push({ ...page, id, fields, version: hash(JSON.stringify(fields)) });
    console.log(id, Object.keys(fields).length, style);
  }
} finally {
  await browser.close();
}
for (const [name, value] of Object.entries({
  layouts,
  styles,
  manifest,
  assets: [...new Set(assets.values())].sort(),
}))
  writeFileSync(out + name + ".json", JSON.stringify(value, null, 2) + "\n");
