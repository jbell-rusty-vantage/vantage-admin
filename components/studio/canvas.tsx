import { useEffect, useRef, useState } from "react";
import type { Page, Values } from "@/lib/studio";

type Props = {
  fluid?: boolean;
  page: Page;
  html: string;
  phone: boolean;
  clean: boolean;
  selected: string;
  values: Values;
  select: (key: string) => void;
  jump: number;
};
export function Canvas({ page, html, phone, clean, selected, values, select, jump, fluid }: Props) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [ready, loaded] = useState(0);
  const design = fluid ? Math.max(1, width) : phone ? 390 : 1200;
  const scale = Math.min(1, width / design);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const doc = iframe.current?.contentDocument;
    if (!doc) return;
    doc.documentElement.classList.toggle("clean", clean);
    for (const node of doc.querySelectorAll<HTMLElement>("[data-field]")) {
      const key = node.dataset.field!;
      const value = values[key] ?? page.fields[key].original;
      node.classList.toggle("chosen", selected === key);
      node.tabIndex = clean ? -1 : 0;
      if (!clean) node.setAttribute("role", "button");
      else node.removeAttribute("role");
      if (node.tagName === "IMG") {
        const image = node as HTMLImageElement;
        if (image.getAttribute("src") !== value) image.src = value;
        image.alt = values[key + ".alt"] ?? page.fields[key + ".alt"]?.original ?? "";
        image.setAttribute("aria-label", image.alt || page.fields[key].label);
      } else if (node.textContent !== value) node.textContent = value;
    }
  }, [page, values, clean, selected, ready]);
  useEffect(() => {
    const doc = iframe.current?.contentDocument;
    if (!doc || clean) return;
    function click(e: MouseEvent | KeyboardEvent) {
      if ("key" in e && e.key !== "Enter" && e.key !== " ") return;
      const el = e.target as HTMLElement;
      let key = el.closest?.<HTMLElement>("[data-field]")?.dataset.field;
      if (!key && "clientX" in e) {
        // Background photos sit below non-interactive overlays.
        key =
          doc
            ?.elementsFromPoint(e.clientX, e.clientY)
            .find((el) => el.matches("img[data-field]"))
            ?.getAttribute("data-field") ?? undefined;
      }
      if (key) {
        e.preventDefault();
        select(key);
      }
    }
    doc.addEventListener("click", click);
    doc.addEventListener("keydown", click);
    return () => {
      doc.removeEventListener("click", click);
      doc.removeEventListener("keydown", click);
    };
  }, [ready, clean, select]);
  useEffect(() => {
    if (jump)
      iframe.current?.contentDocument
        ?.querySelector('[data-field="' + selected.replace(/\.alt$/, "") + '"]')
        ?.scrollIntoView({ block: "center" });
  }, [jump, selected]);
  return (
    <div className="ws-stage" ref={host} style={fluid ? { height: "calc(100dvh - 46px)" } : undefined}>
      <iframe
        ref={iframe}
        sandbox="allow-same-origin"
        title={page.name + " design preview"}
        srcDoc={html}
        onLoad={() => loaded((i) => i + 1)}
        style={{
          width: design,
          height: 100 / (scale || 1) + "%",
          transform: "scale(" + scale + ")",
          left: Math.max(0, (width - design) / 2),
        }}
      />
    </div>
  );
}
