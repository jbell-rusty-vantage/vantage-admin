import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { getAccessTokenCookie, getAdminFromAccessToken } from "@/server/auth";
import { pageById, replica, menu } from "@/server/studio/catalog";
import { readRevision } from "@/server/studio/store";
import { SavedPage } from "@/components/studio/saved-page";
import { StudioError } from "@/server/studio/contract";

export const metadata = { title: "Studio preview", robots: { index: false, follow: false } };
export default async function View({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ revision?: string }>;
}) {
  const token = getAccessTokenCookie(await cookies());
  const user = token ? await getAdminFromAccessToken(token) : null;
  if (!user) redirect("/login");
  if (user.role !== "owner") notFound();
  const { id } = await params;
  const { revision } = await searchParams;
  if (
    !menu.some((p) => p.id === id) ||
    (revision !== undefined && (typeof revision !== "string" || !/^\d{1,9}$/.test(revision)))
  )
    notFound();
  const page = pageById(id);
  const saved = await readRevision(page, revision === undefined ? undefined : Number(revision)).catch((e) => {
    if (e instanceof StudioError && e.status === 404) notFound();
    throw e;
  });
  return <SavedPage page={page} saved={saved} html={replica(page)} />;
}
