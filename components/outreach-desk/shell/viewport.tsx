"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** dvh follows browser chrome. A soft keyboard can shrink only the visual viewport. */
export function DeskViewport({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const shell = ref.current;
    if (!viewport || !shell) return;
    const fit = () => {
      if (viewport.scale !== 1) return;
      shell.style.setProperty("--od-height", viewport.height + "px");
      shell.style.setProperty("--od-top", viewport.offsetTop + "px");
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, []);
  return <div ref={ref} className="od-viewport">{children}</div>;
}
