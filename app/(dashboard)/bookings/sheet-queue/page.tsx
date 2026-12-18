import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAccessTokenCookie, getSessionUserFromAccessToken } from "@/server/auth";
import { SheetQueuePage } from "@/components/sheet-queue/sheet-queue-page";
import { parseQueuePage, parseQueueView } from "@/components/sheet-queue/sheet-queue-model";

/** Owner links follow the queue to Systems. Admin keeps this read-only route. */
export default async function SheetQueueRoute({ searchParams }: { searchParams: Promise<{view?:string;page?:string}> }) {
  const token = getAccessTokenCookie(await cookies());
  const user = token && await getSessionUserFromAccessToken(token);
  if (user && user.role === "owner") {
    const {view,page}=await searchParams;
    redirect("/systems?tab=sheets&view="+parseQueueView(view)+"&page="+parseQueuePage(page));
  }
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the sheet queue…</p>}>
      <SheetQueuePage />
    </Suspense>
  );
}
