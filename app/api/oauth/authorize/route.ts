import { approve, denyLocation, parseAuthorize } from "@/server/oauth/service";
import { currentUser, signInPath } from "@/server/oauth/session";
import { oauthDeps } from "@/server/oauth/wiring";

/** The Allow and Cancel buttons. Everything in the form is checked again; only this Admin's own page may post it. */
export async function POST(request: Request) {
  const deps = await oauthDeps();
  if (!deps) return new Response(null, { status: 404 });
  const { issuer } = deps.config;
  if (request.headers.get("origin") !== issuer) return new Response("Forbidden.", { status: 403 });

  const params = new URLSearchParams(await request.text());
  // Exactly one Allow: a decision smuggled into the link can never outvote the button that was pressed.
  const decisions = params.getAll("decision");
  const allowed = decisions.length === 1 && decisions[0] === "allow";
  params.delete("decision");
  const go = (location: string) =>
    new Response(null, { status: 303, headers: { location: new URL(location, issuer).href, "cache-control": "no-store" } });

  const parsed = parseAuthorize(deps.config, params);
  if (parsed.kind === "invalid") return new Response("Invalid request.", { status: 400 });
  if (parsed.kind === "redirect") return go(parsed.location);

  const user = await currentUser();
  if (!user) return go(signInPath(params));
  if (!allowed) return go(denyLocation(deps.config, parsed.request));
  const location = user.role === "owner" ? await approve(deps, parsed.request, user.id) : null;
  return location ? go(location) : new Response(`Only the Owner can connect ${parsed.request.client.name}.`, { status: 403 });
}
