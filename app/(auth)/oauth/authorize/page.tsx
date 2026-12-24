import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ConnectChatGpt } from "@/components/layout/connect-chatgpt";
import { oauthConfig } from "@/server/oauth/config";
import { parseAuthorize } from "@/server/oauth/service";
import { currentUser, signInPath } from "@/server/oauth/session";

export const metadata: Metadata = { title: "Connect ChatGPT · Vantage Admin", robots: { index: false, follow: false } };

// Never prerender: the deploy build can't read ADMIN_PUBLIC_BASE_URL, so a static page would be a permanent 404.
export const dynamic = "force-dynamic";

/** ChatGPT sends the Owner here to approve the read-only Vantage connection. */
export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const config = oauthConfig();
  if (!config) notFound();
  const query = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([key, value]) => [value ?? []].flat().map((item) => [key, item])),
  );
  const parsed = parseAuthorize(config, query);
  if (parsed.kind === "redirect") redirect(parsed.location);
  if (parsed.kind === "invalid") {
    return (
      <ConnectChatGpt title="This link isn't valid" intro="Start again from ChatGPT: open Plugins, choose Vantage and connect.">
        {null}
      </ConnectChatGpt>
    );
  }

  const user = await currentUser();
  if (!user) redirect(signInPath(query));
  if (user.role !== "owner") {
    return (
      <ConnectChatGpt title="Owner access needed" intro={`You're signed in as ${user.email}. Only the Owner can connect ChatGPT.`}>
        <Link className="connect-secondary" href={signInPath(query)}>Sign in as the Owner</Link>
      </ConnectChatGpt>
    );
  }
  return (
    <ConnectChatGpt title="Connect ChatGPT" intro={`Signed in as ${user.email}`}>
      <ul className="connect-list">
        <li>ChatGPT can read leads, customer contact details and history, bookings, cancellations, costs and rep results.</li>
        <li>It can&apos;t change, send or delete anything in Vantage.</li>
        <li>What it reads becomes part of your ChatGPT conversation.</li>
        <li><strong>Only allow this if you just started it in your own ChatGPT.</strong> If someone sent you this link, cancel.</li>
      </ul>
      <form method="post" action="/api/oauth/authorize">
        {[...query].filter(([name]) => name !== "decision").map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        <button type="submit" name="decision" value="allow">Allow</button>
        <button type="submit" name="decision" value="deny" className="connect-secondary">Cancel</button>
      </form>
      <p className="connect-note">To stop, remove Vantage in ChatGPT. To cut off access from the Vantage side, change your Vantage password.</p>
    </ConnectChatGpt>
  );
}
