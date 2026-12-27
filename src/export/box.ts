import { z } from "zod";
import { MAX_BYTES, MAX_FILES, Refused } from "../intake";
import type { DiskFile } from "../types";
import { dbfToCsv } from "./dbf";

/** A Box account that families can send their files to. */
export type Box = {
  /** Makes a new folder and returns its id. Null when that name is taken. */
  makeFolder(name: string, signal: AbortSignal): Promise<string | null>;
  upload(folder: string, name: string, contents: Uint8Array | string, signal: AbortSignal): Promise<void>;
};
export type Sent = { folder: string; sent: number; notSent: { name: string; why: string }[] };

const TIMEOUT_MS = 60_000;
const ALL_MS = 10 * 60_000;
// Box's own paths on api.box.com and upload.box.com. Not verified: how a Sprites connector tells the two apart. Its page in the dashboard shows an example.
const FOLDERS = "/2.0/folders";
const UPLOAD = "/api/2.0/files/content";
const Folder = z.object({ id: z.string().min(1) });
const Uploaded = z.object({ entries: z.array(z.object({ id: z.string() })).min(1) });

export class BoxFailed extends Error {}

/** Through a Sprite's connector, which holds the key. Null when none is set. */
export function boxFromEnv(env: Record<string, string | undefined>, send: (url: string, init: RequestInit) => Promise<Response> = fetch): Box | null {
  const connector = env.ATTIC_BOX_URL?.trim().replace(/\/+$/, "");
  if (!connector) return null;
  const ask = async (path: string, init: RequestInit) => {
    const answer = await send(connector + path, { method: "POST", ...init, signal: AbortSignal.any([init.signal!, AbortSignal.timeout(TIMEOUT_MS)]) }).catch(() => null);
    if (!answer) throw new BoxFailed("Box could not be reached");
    return answer;
  };
  const read = async <T>(answer: Response, shape: z.ZodType<T>): Promise<T> => {
    // What it answered could repeat a file's name, so only the number is kept.
    if (!answer.ok) throw new BoxFailed(`Box refused it (${answer.status})`);
    const body = shape.safeParse(await answer.json().catch(() => null));
    if (!body.success) throw new BoxFailed("Box's answer could not be read");
    return body.data;
  };
  return {
    async makeFolder(name, signal) {
      const answer = await ask(FOLDERS, { headers: { "content-type": "application/json" }, body: JSON.stringify({ name, parent: { id: "0" } }), signal });
      return answer.status === 409 ? null : (await read(answer, Folder)).id;
    },
    async upload(folder, name, contents, signal) {
      const form = new FormData();
      // Box refuses the file when this part comes after it.
      form.append("attributes", JSON.stringify({ name, parent: { id: folder } }));
      form.append("file", new Blob([contents as BlobPart]), name);
      await read(await ask(UPLOAD, { body: form, signal }), Uploaded);
    },
  };
}

/** Box allows no slashes, control characters or spaces at the end. */
const clean = (title: string) => title.replace(/[/\\\p{C}]+/gu, " ").replace(/\s+/g, " ").trim();

/** Makes the folder, and returns the rest of the work: every file, one after the other, and every table as a spreadsheet too. */
export async function sendToBox(box: Box, title: string, files: DiskFile[], now = new Date()): Promise<() => Promise<Sent>> {
  if (files.length === 0) throw new Refused("There are no files on this disk yet.");
  if (files.length > MAX_FILES || files.reduce((sum, { contents }) => sum + contents.length, 0) > MAX_BYTES) {
    throw new Refused(`This disk has more than ${MAX_FILES} files or ${MAX_BYTES / 1024 / 1024} MB, which is too much to send at once. You can still download the files.`);
  }
  const signal = AbortSignal.timeout(ALL_MS);
  const [day, time] = now.toISOString().split(/[T.]/) as [string, string];
  let folder = `${clean(title) || "Old program"} ${day}`;
  let id = await box.makeFolder(folder, signal);
  // Sent before today, so the time is added.
  if (id === null) id = await box.makeFolder((folder += ` ${time.replaceAll(":", ".")}`), signal);
  if (id === null) throw new BoxFailed("Box has both folder names already");

  return async () => {
    const result: Sent = { folder, sent: 0, notSent: [] };
    for (const { path, contents } of files) {
      // One folder for all, so the old folder stays in the name. DOS names have no spaces, so two files can't end up with one name.
      const name = path.replaceAll("/", " - ");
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
