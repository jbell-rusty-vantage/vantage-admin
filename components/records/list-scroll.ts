"use client";
/**
 * Back from a record page returns to the same list, filters and scroll position. The dashboard scrolls inside
 * `main.crm-scroll`, which browser history does not restore, so a list remembers its scroll when it opens a record
 * and puts it back once its rows are on screen again (the rows come from the cached queries).
 */
import { useEffect } from "react";

const KEY = (listHref: string) => `vantage:list-scroll:${listHref}`;
const scroller = () => document.querySelector<HTMLElement>("main.crm-scroll") ?? document.scrollingElement;

/** Call when a row opens its record page; also marks this list as the page's origin for Back. */
export function rememberListScroll(listHref: string): void {
  window.sessionStorage.setItem("vantage:record-origin", listHref);
  window.sessionStorage.setItem(KEY(listHref), String(scroller()?.scrollTop ?? 0));
}

/** Restores the remembered scroll once, after the list has rows (`ready`). */
export function useRestoreListScroll(listHref: string, ready: boolean): void {
  useEffect(() => {
    if (!ready) return;
    const saved = window.sessionStorage.getItem(KEY(listHref));
    if (saved === null) return;
    const top = Number(saved);
    // Next.js scrolls a newly shown page to its top after it commits, so set the position again for a moment. The
    // key is dropped only by the last attempt, so a cancelled run (React re-running effects) keeps it for the next.
    const delays = [0, 60, 160, 320, 600];
    const timers = delays.map((delay, index) =>
      window.setTimeout(() => {
        if (Number.isFinite(top) && top > 0) scroller()?.scrollTo({ top });
        if (index === delays.length - 1) window.sessionStorage.removeItem(KEY(listHref));
      }, delay),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [listHref, ready]);
}
