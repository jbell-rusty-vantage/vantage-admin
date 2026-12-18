import "@/components/systems/systems.css";
import "@/components/systems/mongo-health.css";
import { Suspense } from "react";
import { SystemsPage } from "@/components/systems/systems-page";

export default async function SystemsRoute({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams;
  return <Suspense fallback={<p>Loading systems…</p>}><SystemsPage tab={tab==="mongo"||tab==="locations"||tab==="websites"||tab==="sheets"?tab:"overview"}/></Suspense>;
}
