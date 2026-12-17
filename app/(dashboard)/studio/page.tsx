import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAccessTokenCookie, getAdminFromAccessToken } from "@/server/auth";
import { Studio } from "@/components/studio/studio";
import "@/components/studio/studio.css";

export default async function StudioRoute() {
  const token = getAccessTokenCookie(await cookies());
  const actor = token ? await getAdminFromAccessToken(token) : null;
  if (actor?.role !== "owner") redirect("/leads");
  return <Studio />;
}
