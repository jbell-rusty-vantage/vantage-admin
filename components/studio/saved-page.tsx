"use client";
import type { Page, Revision } from "@/lib/studio";
import { Canvas } from "./canvas";
import "./studio.css";
export function SavedPage({ page, saved, html }: { page: Page; saved: Revision; html: string }) {
  return (
    <div className="ws" style={{ maxWidth: "none" }}>
      <div className="ws-caption">
        <strong>
          {page.name} · {page.locale.toUpperCase()} · Revision {saved.revision}
        </strong>
        <span>Studio preview · Forms and links disabled</span>
        <a href="/studio">Website Studio</a>
      </div>
      <Canvas
        page={page}
        html={html}
        values={saved.values}
        clean
        phone={false}
        selected=""
        select={() => {}}
        jump={0}
        fluid
      />
    </div>
  );
}
