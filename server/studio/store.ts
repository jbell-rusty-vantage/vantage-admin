import mongoose from "mongoose";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { connectAdminMongo } from "@/lib/db/adminMongo";
import {
  changeLibrary,
  differences,
  researchChange,
  type Library,
  type Media,
  type Page,
  type Revision,
} from "@/lib/studio";
import { StudioError, validateDraft } from "./contract";

type Stamp = { author: string; saved: string };
type RecordRow = Omit<Revision, "values"> & { _id: string; patch: [string, string][] };
type LibraryRow = Library & Stamp & { _id: string };
type Photo = Media & Stamp & { _id: string; bytes: Buffer };
const stamp = (author: string) => ({ author, saved: new Date().toISOString() });
const conflict = () => new StudioError(409, "Another owner saved first. Your edits are still here.");
const missing = () => new StudioError(404, "This version or image is unavailable.");
const key = (page: Page, n: number) => page.id + ":" + String(n).padStart(9, "0");

async function collections() {
  await connectAdminMongo();
  const db = mongoose.connection.db!;
  return {
    records: db.collection<RecordRow>("website_studio_preview_revisions"),
    research: db.collection<LibraryRow>("website_studio_research"),
    photos: db.collection<Photo>("website_studio_media"),
  };
}
export async function readRevision(page: Page, n?: number): Promise<Revision> {
  const { records } = await collections();
  const row =
    n === 0
      ? null
      : await records.findOne(
          { _id: n === undefined ? { $gte: key(page, 1), $lte: key(page, 999999999) } : key(page, n) },
          { sort: { _id: -1 } },
        );
  if (!row && n) throw missing();
  if (!row) return { revision: 0, values: {}, version: page.version, saved: "", author: "Website source" };
  const { revision, version, saved, author, patch } = row;
  if (version !== page.version)
    throw new StudioError(412, "The saved layout has changed. Check this page’s field mapping before continuing.");
  return { revision, version, saved, author, values: Object.fromEntries(patch) };
}
export async function readHistory(page: Page, revision: number) {
  const { records } = await collections();
  return records
    .find({ _id: { $gte: key(page, 1), $lte: key(page, revision) } }, { projection: { patch: 0, _id: 0 } })
    .sort({ _id: -1 })
    .limit(50)
    .toArray();
}
export async function savePage(page: Page, input: unknown, author: string) {
  const { expected, values, media } = validateDraft(page, input);
  const { records, photos } = await collections();
  const base = await readRevision(page);
  if (base.revision !== expected) throw conflict();
  if (!differences(page, base.values, values).length) return base;
  if (media.length && (await photos.countDocuments({ _id: { $in: media } })) !== media.length) throw missing();
  const revision = expected + 1;
  const saved = { revision, version: page.version, ...stamp(author) };
  // A unique _id for each page/revision means competing saves cannot both win.
  await records.insertOne({ _id: key(page, revision), ...saved, patch: Object.entries(values) });
  return { ...saved, values };
}
export async function readResearch(): Promise<Library> {
  const { research } = await collections();
  const row = await research.findOne({ _id: "library" });
  return { entries: row?.entries ?? [], revision: row?.revision ?? 0 };
}
export async function saveResearch(input: unknown, author: string) {
  const { expected, entry } = researchChange.parse(input);
  const { research } = await collections();
  const current = await readResearch();
  if (current.revision !== expected) throw conflict();
  const next = changeLibrary(current, entry);
  if (next.entries.length > 500 || Buffer.byteLength(JSON.stringify(next)) > 2000000)
    throw new StudioError(400, "Library full. Remove older notes first.");
  const result = await research.updateOne(
    { _id: "library", revision: expected },
    { $set: { ...next, ...stamp(author) } },
    { upsert: expected === 0 },
  );
  if (!result.matchedCount && !result.upsertedCount) throw conflict();
  return next;
}
export async function encodePhoto(bytes: Buffer) {
  try {
    const image = sharp(bytes, { limitInputPixels: 24000000, failOn: "error" });
    const meta = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format) || (meta.pages ?? 1) > 1) throw Error();
    return await image
      .rotate()
      .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new StudioError(400, "Choose a valid still JPG, PNG or WebP up to 24 megapixels.");
  }
}
export async function uploadPhoto(bytes: Buffer, name: string, author: string) {
  const { data, info } = await encodePhoto(bytes);
  if (data.length > 3500000) throw new StudioError(413, "Choose a smaller photo.");
  const id = createHash("sha256").update(data).digest("hex");
  const { photos } = await collections();
  const media = { id, name: name.slice(0, 120), width: info.width, height: info.height };
  await photos.updateOne(
    { _id: id },
    { $setOnInsert: { ...stamp(author), ...media, bytes: data } },
    { upsert: true },
  );
  return media;
}
export async function listPhotos() {
  const { photos } = await collections();
  return photos
    .find({}, { projection: { id: 1, name: 1, width: 1, height: 1, _id: 0 } })
    .sort({ saved: -1 })
    .limit(250)
    .toArray();
}
export async function getPhoto(id: string) {
  const { photos } = await collections();
  const photo = await photos.findOne({ _id: id }, { promoteBuffers: true });
  if (!photo) throw missing();
  return new Uint8Array(photo.bytes);
}
