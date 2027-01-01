import { z } from "zod";
import { MAX_BYTES, MAX_FILES, Refused } from "../intake";
import type { DiskFile } from "../types";
import { dbfToCsv } from "./dbf";

/** A Box account. Attic only reads and adds: there is no way here to change, delete or share what is in it. */
export type Box = {
  /** Makes a new folder and returns its id. Null when that name is taken. */
  makeFolder(name: string, signal: AbortSignal, parent?: string): Promise<string | null>;
  upload(folder: string, name: string, contents: Uint8Array | string, signal: AbortSignal): Promise<void>;
  /** Everything directly in a folder. */
  list(folder: string, signal: AbortSignal): Promise<BoxItem[]>;
  /** The file, checked against the fingerprint that Box gave for it. */
  download(file: BoxFile, signal: AbortSignal): Promise<Uint8Array>;
};
export type BoxFile = { type: "file"; id: string; name: string; sha1: string; size: number };
export type BoxItem = BoxFile | { type: "folder"; id: string; name: string };
/** The folder that holds everything else. */
export const ROOT = "0";
export type Sent = { folder: string; sent: number; notSent: { name: string; why: string }[] };

const TIMEOUT_MS = 60_000;
const ALL_MS = 10 * 60_000;
// The connector's own paths. Uploads go to another address at Box, which the connector keeps under /upload, without a version. See docs/SPRITES.md.
const FOLDERS = "/2.0/folders";
const FILES = "/2.0/files";
const UPLOAD = "/upload/files/content";
const Folder = z.object({ id: z.string().min(1) });
const PAGE = 1_000;
// A bookmark has neither a fingerprint nor contents, so it is left out.
const Item = z.discriminatedUnion("type", [
  z.object({ type: z.literal("file"), id: z.string().regex(/^\d+$/), name: z.string(), sha1: z.string().toLowerCase().regex(/^[0-9a-f]{40}$/), size: z.int().min(0) }),
  z.object({ type: z.literal("folder"), id: z.string().regex(/^\d+$/), name: z.string() }),
  z.object({ type: z.literal("web_link") }),
]);
const Page = z.object({ total_count: z.int().min(0), limit: z.int().min(1).default(PAGE), entries: z.array(Item) });
// The connector's sign-in to Box can lapse for some seconds. Box did nothing yet when it answers one of these, so asking again is safe.
const NOT_YET = new Set([401, 429]);
const TRIES = 6;
const Uploaded = z.object({ entries: z.array(z.object({ id: z.string() })).min(1) });

export class BoxFailed extends Error {}

/** Through a Sprite's connector, which holds the key. Null when none is set. */
export function boxFromEnv(env: Record<string, string | undefined>, send: (url: string, init: RequestInit) => Promise<Response> = fetch, pauseMs = 1_000): Box | null {
  const connector = env.ATTIC_BOX_URL?.trim().replace(/\/+$/, "");
  if (!connector) return null;
  const ask = async (path: string, init: RequestInit) => {
    for (let attempt = 1; ; attempt++) {
      const answer = await send(connector + path, { method: "POST", ...init, signal: AbortSignal.any([init.signal!, AbortSignal.timeout(TIMEOUT_MS)]) }).catch(() => null);
      if (!answer) throw new BoxFailed("Box could not be reached");
      if (!NOT_YET.has(answer.status) || attempt === TRIES || init.signal!.aborted) return answer;
      await Bun.sleep(pauseMs * 2 ** (attempt - 1));
    }
  };
  const read = async <T>(answer: Response, shape: z.ZodType<T>): Promise<T> => {
    // What it answered could repeat a file's name, so only the number is kept.
    if (!answer.ok) throw new BoxFailed(`Box refused it (${answer.status})`);
    const body = shape.safeParse(await answer.json().catch(() => null));
    if (!body.success) throw new BoxFailed("Box's answer could not be read");
    return body.data;
  };
  return {
    async makeFolder(name, signal, parent = ROOT) {
      const answer = await ask(FOLDERS, { headers: { "content-type": "application/json" }, body: JSON.stringify({ name, parent: { id: parent } }), signal });
      return answer.status === 409 ? null : (await read(answer, Folder)).id;
    },
    async upload(folder, name, contents, signal) {
      const form = new FormData();
      // Box refuses the file when this part comes after it.
      form.append("attributes", JSON.stringify({ name, parent: { id: folder } }));
      form.append("file", new Blob([contents as BlobPart]), name);
      await read(await ask(UPLOAD, { body: form, signal }), Uploaded);
    },
    async list(folder, signal) {
      const items: BoxItem[] = [];
      for (let offset = 0, total = 1; offset < total; ) {
        const page = await read(await ask(`${FOLDERS}/${folder}/items?fields=id,type,name,sha1,size&limit=${PAGE}&offset=${offset}`, { method: "GET", signal }), Page);
        for (const item of page.entries) if (item.type !== "web_link") items.push(item);
        // By the limit it used, which may be lower than ours. A page can hold fewer than that and still not be the last.
        offset += page.limit;
        total = page.total_count;
      }
      return items;
    },
    async download({ id, sha1 }, signal) {
      // Box sends the contents from another address, and fetch follows it there.
      const answer = await ask(`${FILES}/${id}/content`, { method: "GET", signal });
      if (!answer.ok) throw new BoxFailed(`Box refused it (${answer.status})`);
      const contents = await answer.bytes().catch(() => null);
      if (!contents || sha1Of(contents) !== sha1) throw new BoxFailed("A file from Box did not arrive whole");
      return contents;
    },
  };
}

export const sha1Of = (contents: Uint8Array | string) => new Bun.CryptoHasher("sha1").update(contents).digest("hex");

/** Box allows no slashes, control characters or spaces at the end. */
export const clean = (title: string) => title.replace(/[/\\\p{C}]+/gu, " ").replace(/\s+/g, " ").trim();

/** Makes a folder that wasn't there. The time is added when its name is taken, so two results never mix. */
export async function newFolder(box: Box, name: string, taken: string, signal: AbortSignal, parent = ROOT): Promise<{ id: string; name: string }> {
  for (const each of [name, taken]) {
    const id = await box.makeFolder(each, signal, parent);
    if (id !== null) return { id, name: each };
  }
  throw new BoxFailed("Box has both folder names already");
}
/** The day and the time, as they go into a folder's name. */
export const stamp = (now: Date) => now.toISOString().slice(0, 19).replaceAll(":", ".").split("T") as [day: string, time: string];

/** One folder for all, so the old folder stays in the name. DOS names have no spaces, so two files can't end up with one name. */
export const flatName = (path: string) => path.replaceAll("/", " - ");

/** Makes the folder, and returns the rest of the work: every file, one after the other, and every table as a spreadsheet too. */
export async function sendToBox(box: Box, title: string, files: DiskFile[], now = new Date()): Promise<() => Promise<Sent>> {
  if (files.length === 0) throw new Refused("There are no files on this disk yet.");
  if (files.length > MAX_FILES || files.reduce((sum, { contents }) => sum + contents.length, 0) > MAX_BYTES) {
    throw new Refused(`This disk has more than ${MAX_FILES} files or ${MAX_BYTES / 1024 / 1024} MB, which is too much to send at once. You can still download the files.`);
  }
  const signal = AbortSignal.timeout(ALL_MS);
  const [day, time] = stamp(now);
  const wanted = `${clean(title) || "Old program"} ${day}`;
  const { id, name: folder } = await newFolder(box, wanted, `${wanted} ${time}`, signal);

  return async () => {
    const result: Sent = { folder, sent: 0, notSent: [] };
    for (const { path, contents } of files) {
      const name = flatName(path);
      const put = async (name: string, contents: () => Uint8Array | string) => {
        try {
          await box.upload(id, name, contents(), signal);
          result.sent++;
        } catch (error) {
          if (!(error instanceof BoxFailed || error instanceof Refused)) throw error;
          result.notSent.push({ name, why: error instanceof Refused ? "Attic can't read this table, so there is no spreadsheet of it." : `${error.message}.` });
        }
      };
      await put(name, () => contents);
      if (/\.dbf$/i.test(path)) await put(`${name}.csv`, () => dbfToCsv(contents));
    }
    return result;
  };
}
