import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export const extensionListing = "https://chromewebstore.google.com/detail/granot-sync/mnfinkiglgagkfokimdnpkhlgemjnhfd";
const marks = {
  mongo: "/services/mongo.svg",
  sheets: "/services/sheets.png",
  extension: "/services/extension.png",
  granot: "/companies/dashboard/granot.webp",
  vercel: "/vercel.svg",
};
type Mark = keyof typeof marks;
export function Product({ name }: { name: Mark }) {
  return <Image className={"ws-product ws-" + name} alt="" unoptimized width={24} height={24} src={marks[name]} />;
}

export function Entry({
  href,
  title,
  mark,
  detail,
  action,
}: {
  href: string;
  title: string;
  mark?: Mark;
  detail?: ReactNode;
  action?: ReactNode;
}) {
  const body = (
    <>
      {mark && <Product name={mark} />}
      <span>
        <b>{title}</b>
        {detail && <small>{detail}</small>}
      </span>
      {action && <strong>{action}</strong>}
    </>
  );
  return href.startsWith("https:") ? (
    <a className="ws-entry" href={href} target="_blank" rel="noreferrer">
      {body}
    </a>
  ) : (
    <Link className="ws-entry" href={href}>
      {body}
    </Link>
  );
}

export function Panel({ title, children, action }: { title: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="crm-card ws-panel">
      <header>
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

export function WorkspaceTabs({
  tabs,
  active,
  href,
  label,
}: {
  tabs: Record<string, string>;
  active: string;
  href: (key: string) => string;
  label: string;
}) {
  return (
    <nav className="ws-tabs" aria-label={label}>
      {Object.entries(tabs).map(([key, name]) => (
        <Link key={key} href={href(key)} aria-current={active === key ? "page" : undefined}>
          {name}
        </Link>
      ))}
    </nav>
  );
}

export function Stamp({ iso }: { iso?: string }) {
  return (
    <small>
      {iso
        ? new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "short", timeStyle: "short" }) + " ET"
        : "Time unavailable"}
    </small>
  );
}
