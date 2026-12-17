import { z } from "zod";
import type { Page, Values } from "@/lib/studio";
import { photos } from "./catalog";

import { StudioError } from "./error";
export { StudioError };
export function guard(request: Request, role?: string) {
  if (!role) throw new StudioError(401, "Sign in again to continue.");
  if (role !== "owner") throw new StudioError(403, "Website Studio is reserved for Owners.");
  if (
    request.method !== "GET" &&
    (request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("sec-fetch-site") === "cross-site")
  )
    throw new StudioError(403, "Use the dashboard to save changes.");
}

const proposal = z.strictObject({
  expected: z.int().nonnegative().max(999999998),
  version: z.string(),
  values: z.record(z.string(), z.string()),
});

export function validateDraft(page: Page, input: unknown) {
  const { expected, version, values } = proposal.parse(input);
  if (version !== page.version)
    throw new StudioError(412, "The site layout changed. Reopen Studio before saving.");
  const cleaned: Values = {};
  const media = new Set<string>();
  for (const [key, value] of Object.entries(values)) {
    if (!Object.hasOwn(page.fields, key)) throw new StudioError(400, "Unknown page field.");
    const field = page.fields[key];
    if (field.original === value) continue;
    if (field.kind === "image") {
      const match = /^\/api\/studio\/media\/([a-f0-9]{64})$/.exec(value);
      if (match) media.add(match[1]);
      else if (!photos.some((photo) => photo.original === value))
        throw new StudioError(400, "Select a Studio image.");
    } else if (!value.trim() || value.length > 5000 || /[\x00-\x08\x0b-\x1f]/.test(value))
      throw new StudioError(400, "Enter between 1 and 5,000 characters per field.");
    cleaned[key] = value;
  }
  return { expected, values: cleaned, media: [...media] };
}
