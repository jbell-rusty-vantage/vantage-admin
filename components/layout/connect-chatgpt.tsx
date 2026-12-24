import type { ReactNode } from "react";
import { VantageMark } from "@/components/brand/brand-logo";

/** The sign-in card's frame, used to approve the ChatGPT connection. */
export function ConnectChatGpt({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <main className="login-stage">
      <section className="login-card">
        <div className="login-brand"><VantageMark />Vantage</div>
        <h1>{title}</h1>
        <p>{intro}</p>
        {children}
      </section>
    </main>
  );
}
