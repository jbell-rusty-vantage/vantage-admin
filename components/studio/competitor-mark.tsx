import Image from "next/image";
import { useState } from "react";

const companies = [
  { domain: "safeshipmoving.com", names: ["safe ship", "safe ship moving", "safe ship moving services"], file: "safe-ship" },
  { domain: "allied.com", names: ["allied", "allied van lines"], file: "allied" },
  { domain: "mayflower.com", names: ["mayflower", "mayflower transit", "mayflower moving"], file: "mayflower" },
];

export function competitorMark(topic: string) {
  const name = topic.trim().toLowerCase().replace(/\s+/g, " ");
  const match = companies.find(company => company.names.includes(name));
  if (match) return match.file;
  try {
    const url = new URL(/^https?:\/\//.test(name) ? name : "https://" + name);
    if (url.username || url.password || url.port) return;
    return companies.find(company => company.domain === url.hostname.replace(/^www\./, ""))?.file;
  } catch {
    return;
  }
}

export function CompetitorMark({ topic }: { topic: string }) {
  const file = competitorMark(topic);
  const [failed, setFailed] = useState("");
  const initials = topic.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
  return (
    <span aria-hidden="true" className="ws-competitor">
      {file && failed !== file ? (
        <Image unoptimized src={`/vantage/${file}.webp`} width={42} height={28} alt="" onError={() => setFailed(file)} />
      ) : initials}
    </span>
  );
}
