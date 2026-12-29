import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ConnectApp } from "@/components/layout/connect-app";
import { oauthConfig } from "@/server/oauth/config";
import { parseAuthorize } from "@/server/oauth/service";
import { currentUser, signInPath } from "@/server/oauth/session";

export const metadata: Metadata = { title: "Connect an app · Vantage Admin", robots: { index: false, follow: false } };

// Never prerender: the deploy build can't read ADMIN_PUBLIC_BASE_URL, so a static page would be a permanent 404.
export const dynamic = "force-dynamic";

/** ChatGPT, Codex or Claude sends the Owner here to approve the Vantage connection. */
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
      <ConnectApp title="This link isn't valid" intro="Start again from the app you want to connect: ChatGPT, Codex or Claude.">
        {null}
      </ConnectApp>
    );
  }

  const { client, redirectUri, canWrite } = parsed.request;
  const { host } = new URL(redirectUri);
  const source = client.redirectUri === "loopback" ? `${client.name} on this computer` : `your own ${client.name}`;
  const user = await currentUser();
  if (!user) redirect(signInPath(query));
  if (user.role !== "owner") {
    return (
      <ConnectApp title="Owner access needed" intro={`You're signed in as ${user.email}. Only the Owner can connect ${client.name}.`}>
        <Link className="connect-secondary" href={signInPath(query)}>Sign in as the Owner</Link>
      </ConnectApp>
    );
  }
  return (
    <ConnectApp title={`Connect ${client.name}`} intro={`Signed in as ${user.email}`}>
      <ul className="connect-list">
        <li>{client.name} can read leads, customer contact details and history, bookings, cancellations, costs and rep results.</li>
        {canWrite ? (
          <li><strong>It can create, change and delete leads, bookings and cancellations</strong> in Vantage, Master Leads and Master Booked. It shows you each change before saving, and it is saved under your name.</li>
        ) : (
          <li>It can&apos;t change, send or delete anything in Vantage.</li>
        )}
        <li>What it reads becomes part of your {client.name} conversation.</li>
        <li><strong>Only allow this if you just started it in {source}.</strong> If someone sent you this link, cancel.</li>
      </ul>
      <form method="post" action="/api/oauth/authorize">
        {[...query].filter(([name]) => name !== "decision").map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        <button type="submit" name="decision" value="allow">{canWrite ? "Allow reading and changes" : "Allow"}</button>
        {canWrite ? <button type="submit" name="decision" value="allow_read" className="connect-secondary">Allow reading only</button> : null}
        <button type="submit" name="decision" value="deny" className="connect-secondary">Cancel</button>
      </form>
      <p className="connect-note">
        Returns to <strong>{host}</strong>
        {client.redirectUri === "loopback" ? `, a program on this computer. Vantage can't confirm that it is ${client.name}.` : "."}
      </p>
      <p className="connect-note">To stop, remove Vantage in {client.name}. To cut off access from the Vantage side, change your Vantage password.</p>
    </ConnectApp>
  );
}
