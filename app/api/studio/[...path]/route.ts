import { cookies } from "next/headers";
import { ZodError } from "zod";
import {
  getAccessTokenCookie,
  getAdminFromAccessToken,
  getRefreshTokenCookie,
  refreshAdminSession,
  setAuthCookies,
} from "@/server/auth";
import { guard, StudioError } from "@/server/studio/contract";
import { menu, pageById, photos, replica } from "@/server/studio/catalog";
import {
  readRevision,
  readHistory,
  readResearch,
  saveResearch,
  savePage,
  getPhoto,
  listPhotos,
  uploadPhoto,
} from "@/server/studio/store";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const ok = (data: unknown) => Response.json({ data }, { headers });

async function payload(req: Request, max: number) {
  const stream = req.body?.getReader();
  if (!stream) throw new StudioError(400, "Missing input.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await stream.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await stream.cancel();
      throw new StudioError(413, "File or draft is too large.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  try {
    const jar = await cookies();
    const token = getAccessTokenCookie(jar);
    let user = token ? await getAdminFromAccessToken(token) : null;
    if (!user) {
      const refresh = getRefreshTokenCookie(jar);
      const session = refresh ? await refreshAdminSession(refresh) : null;
      if (session) {
        setAuthCookies(jar, session.tokens.accessToken, session.tokens.refreshToken);
        user = await getAdminFromAccessToken(session.tokens.accessToken);
      }
    }
    guard(req, user?.role);
    const actor = user!.email;
    const { path } = await ctx.params;
    const route = path.join("/");
    if (req.method === "GET") {
      if (route === "catalog") return ok({ menu, photos });
      if (route === "research") return ok(await readResearch());
      if (route === "media") return ok(await listPhotos());
      if (/^media\/[a-f0-9]{64}$/.test(route))
        return new Response(await getPhoto(path[1]), { headers: { ...headers, "Content-Type": "image/webp" } });
      if (path[0] === "page" && path.length === 2) {
        const page = pageById(path[1]);
        const current = await readRevision(page);
        return ok({ page, current, history: await readHistory(page, current.revision), html: replica(page) });
      }
      if (/^page\/[a-z0-9-]+\/\d{1,9}$/.test(route))
        return ok(await readRevision(pageById(path[1]), Number(path[2])));
    }
    if (req.method === "POST" && route === "media") {
      return ok(
        await uploadPhoto(
          await payload(req, 2 * 1024 * 1024),
          new URL(req.url).searchParams.get("name") || "Upload",
          actor,
        ),
      );
    }
    if (req.method === "PUT" && req.headers.get("content-type") === "application/json") {
      const body = JSON.parse((await payload(req, 500000)).toString());
      if (route === "research") return ok(await saveResearch(body, actor));
      if (path[0] === "page" && path.length === 2) return ok(await savePage(pageById(path[1]), body, actor));
    }
    throw new StudioError(404, "Unknown Studio request.");
  } catch (e) {
    const problem =
      e instanceof StudioError
        ? e
        : e instanceof ZodError || e instanceof SyntaxError
          ? new StudioError(400, "Check the fields, date and source URL.")
          : e instanceof Error && "code" in e && e.code === 11000
            ? new StudioError(409, "A newer version was saved. Refresh before trying again.")
            : new StudioError(503, "Studio is temporarily unavailable. Retry to check the latest version.");
    return Response.json({ error: problem.message }, { status: problem.status, headers });
  }
}
export const GET = handle;
export const PUT = handle;
export const POST = handle;
