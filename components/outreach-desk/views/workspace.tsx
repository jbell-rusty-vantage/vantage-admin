"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { useDeskUrl } from "../data/use-desk-url";
import type { useQueue } from "../data/use-desk-reads";
import { DeskIcon } from "../desk-icons";
import { deskCopy } from "../outreach-desk-copy";

type Queue = ReturnType<typeof useQueue>;
type Url = ReturnType<typeof useDeskUrl>;

/** The same mounted detail switches between a grid cell and the top layer. */
export function Surface({ children, label, close, docked = false, mode = "standard" }: {
  children: ReactNode; label: string; close: () => void; docked?: boolean; mode?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const previous = document.activeElement;
    const narrow = matchMedia("(max-width: 920px)");
    const sync = () => {
      const modal = !docked || narrow.matches || dialog.dataset.mode === "full";
      if (dialog.open && modal === dialog.matches(":modal")) return;
      const body = dialog.querySelector(".od-panel-scroll");
      const y = body?.scrollTop;
      dialog.close();
      if (modal) dialog.showModal();
      else dialog.open = true;
      if (body && y !== undefined) body.scrollTop = y;
    };
    sync();
    narrow.addEventListener("change", sync);
    const observer = new MutationObserver(sync);
    observer.observe(dialog, { attributes: true, attributeFilter: ["data-mode"] });
    return () => {
      observer.disconnect();
      narrow.removeEventListener("change", sync);
      dialog.close();
      const selected = dialog.closest(".od-root")?.querySelector<HTMLElement>('tr[data-subject][aria-selected="true"]');
      const target = selected ?? previous;
      if (target instanceof HTMLElement && target.isConnected) target.focus({ preventScroll: true });
    };
  }, [docked]);
  useLayoutEffect(() => {
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !ref.current?.matches(":modal") && !document.querySelector(":popover-open")) close();
    };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [close]);
  return <dialog className={docked ? "od-workspace__side" : "od-drawer"} ref={ref} data-mode={mode}
    aria-label={label} onCancel={(e) => { e.preventDefault(); close(); }}
    onClick={(e) => { if (e.target === e.currentTarget && e.clientX < e.currentTarget.getBoundingClientRect().left) close(); }}>
    {children}
  </dialog>;
}

export function Selection({ queue, url, children, drawer = false }: {
  queue: Queue; url: Url; children: ReactNode; drawer?: boolean;
}) {
  const [wide, setWide] = useState(false);
  const [full, setFull] = useState(false);
  const id = url.get("lead");
  const index = queue.rows.findIndex((row) => row.subject_id === id);
  const more = queue.query.hasNextPage;
  const close = () => {
    if (drawer) document.querySelector('tr[data-subject][aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    url.update({ lead: null });
  };
  const next = async () => {
    const row = queue.rows[index + 1];
    if (row) return url.update({ lead: row.subject_id });
    const current = location.href;
    const result = await queue.query.fetchNextPage({ cancelRefetch: false });
    if (result.error || current !== location.href) return;
    const rows = result.data?.pages.flatMap((page) => page.rows) ?? [];
    const position = rows.findIndex((item) => item.subject_id === id);
    if (position >= 0 && rows[position + 1]) url.update({ lead: rows[position + 1]!.subject_id });
  };
  const mode = full ? "full" : wide ? "wide" : "standard";
  return <Surface label={deskCopy.lead.region} close={close} docked={!drawer} mode={mode}>
    <div className="od-panel-tools">
      <button className="od-return" onClick={close}><DeskIcon name="back" /> Back</button>
      <span className="od-spacer" />
      {!full && <button className="od-resize" aria-label={wide ? "Restore panel" : "Expand panel"} onClick={() => setWide(!wide)}><DeskIcon name={wide ? "shrink" : "expand"} /></button>}
      <button className="od-resize" aria-label={full ? "Restore panel" : "Full screen"} onClick={() => setFull(!full)}><DeskIcon name={full ? "shrink" : "full"} /></button>
      <button aria-label={deskCopy.lead.close} onClick={close}><DeskIcon name="close" /></button>
    </div>
    <div className="od-panel-scroll" key={id} tabIndex={0} aria-label="Lead information">
      {index < 0 && queue.first && !more && !queue.query.error && <p className="od-queue__note">{deskCopy.my.selectedNotInList}</p>}
      {children}
    </div>
    <footer className="od-panel-tools">
      <span className="od-spacer" aria-live="polite">{index >= 0 ? `${index + 1} of ${queue.rows.length}${more ? " loaded" : ""}` : "Selected lead"}</span>
      <button aria-label="Previous lead" disabled={index <= 0} onClick={() => url.update({ lead: queue.rows[index - 1]!.subject_id })}><DeskIcon name="left" /></button>
      <button aria-label="Next lead" disabled={index < 0 || queue.query.isFetching || (!more && index + 1 >= queue.rows.length)} onClick={next}><DeskIcon name="right" /></button>
    </footer>
  </Surface>;
}

/** Keep the first visible subject at its pixel offset across refreshes and column changes.
 * Only stepping to a different lead may reveal a row outside that anchor. */
export function Workspace({ intro, children, detail, url, queue }: {
  intro: ReactNode; children: ReactNode; detail: ReactNode; url: Url; queue: Queue;
}) {
  const list = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ id?: string; offset: number } | null>(null);
  const previous = useRef<string | null>(null);
  const restored = useRef<number | null>(null);
  const lead = url.get("lead");
  const { update } = url;
  useLayoutEffect(() => {
    if (queue.revoked && lead) update({ lead: null }, { replace: true });
  }, [lead, queue.revoked, update]);
  useLayoutEffect(() => {
    const column = list.current!;
    const lane = column.parentElement!;
    const intro = lane.querySelector<HTMLElement>(".od-workspace__intro")!;
    const frame = lane.parentElement!;
    const narrow = matchMedia("(max-width: 920px)");
    const scroller = () => narrow.matches ? frame : frame.hasAttribute("data-flow") ? lane : column;
    const rows = () => Array.from(column.querySelectorAll<HTMLElement>("tr[data-subject]"));
    const offset = (row: HTMLElement) => row.getBoundingClientRect().top - scroller().getBoundingClientRect().top;
    let lastWidth = column.clientWidth;
    let lastHeight = column.clientHeight;
    const capture = () => {
      // Layout can clamp scrollTop before ResizeObserver runs. That scroll event
      // must not overwrite the original subject when the panel is restored.
      if (column.clientWidth !== lastWidth || column.clientHeight !== lastHeight || scroller().scrollTop === restored.current) return;
      restored.current = null;
      const first = scroller().scrollTop > 0 && rows().find((row) => offset(row) + row.offsetHeight > 0);
      anchor.current = first ? { id: first.dataset.subject, offset: offset(first) } : null;
    };
    const fitIntro = () => {
      // Measure the full grid width even when the intro is currently in the narrower list.
      // Otherwise wrapped controls can keep the list in that mode after a warning clears.
      if (frame.hasAttribute("data-flow")) intro.style.inlineSize = "100cqi";
      const flow = !narrow.matches && intro.offsetHeight > frame.clientHeight * .55;
      intro.style.removeProperty("inline-size");
      frame.toggleAttribute("data-flow", flow);
    };
    const restore = () => {
      fitIntro();
      const saved = anchor.current;
      const row = saved && rows().find((item) => item.dataset.subject === saved.id);
      lastWidth = column.clientWidth;
      lastHeight = column.clientHeight;
      if (row) {
        scroller().scrollTop += offset(row) - saved.offset;
        restored.current = scroller().scrollTop;
      }
    };
    restore();
    const selected = lead && rows().find((row) => row.dataset.subject === lead);
    if (selected && previous.current !== lead) {
      const y = offset(selected);
      // Opening the first docked panel can wrap every row. Reveal the selected lead in
      // the new column, but preserve directly clicked rows when the panel is already open.
      const area = scroller();
      const opening = !previous.current;
      const visible = y < area.clientHeight && y + selected.offsetHeight > 0;
      const keepPosition = opening
        ? (narrow.matches && visible) || (selected === rows()[0] && area.scrollTop === 0)
        : selected === document.activeElement;
      const reveal = !keepPosition && (y < 0 || y + selected.offsetHeight > area.clientHeight);
      previous.current = lead;
      if (reveal) {
        area.scrollTop += y < 0 ? y : y + Math.min(0, selected.offsetHeight - area.clientHeight);
        restored.current = null;
        capture();
      }
    }
    if (!lead) previous.current = null;
    if (!anchor.current) capture();
    const observer = new ResizeObserver(restore);
    observer.observe(frame);
    observer.observe(intro);
    observer.observe(column);
    const table = column.querySelector("table");
    if (table) observer.observe(table);
    const containers = [frame, lane, column];
    for (const el of containers) el.addEventListener("scroll", capture);
    return () => {
      observer.disconnect();
      for (const el of containers) el.removeEventListener("scroll", capture);
    };
  }, [lead, queue.first, queue.rows.length]);
  return <div className="od-scroll od-split">
    <div className="od-page od-workspace" tabIndex={0}>
      <div className="od-workspace__lane" tabIndex={0}>
        <div className="od-workspace__intro">{intro}</div>
        <div ref={list} className="od-workspace__main" tabIndex={0} aria-label="Lead list">
          {children}
        </div>
      </div>
      {lead && !queue.revoked && <Selection url={url} queue={queue}>{detail}</Selection>}
    </div>
  </div>;
}
