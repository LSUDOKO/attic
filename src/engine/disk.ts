import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import type { Change, DiskFile } from "../types";
import type { DiskChanges } from "./machine";

export type Disk = { files: DiskFile[]; folders: string[] };
export type DiskChange = Extract<Change, { kind: "makeFolder" | "copyFile" }>;

// A half-written file keeps this ending, so it is never mistaken for a real one.
const UNFINISHED = ".attic-new";

export async function readDisk(folder: string): Promise<Disk> {
  const disk: Disk = { files: [], folders: [] };
  for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
    const full = join(entry.parentPath, entry.name);
    const path = relative(folder, full).split(sep).join("/");
    if (entry.isDirectory()) disk.folders.push(path);
    else if (entry.isFile() && !path.endsWith(UNFINISHED)) disk.files.push({ path, contents: await Bun.file(full).bytes() });
  }
  disk.files.sort((a, b) => (a.path < b.path ? -1 : 1));
  // A parent must be made before what is inside it.
  disk.folders.sort();
  return disk;
}

/** Puts what the program did onto the real disk. Each file is replaced in one move, so a crash leaves the old or the new one. */
export async function writeChanges(folder: string, { files, folders, deleted }: DiskChanges): Promise<void> {
  // A program may put a folder where a file was. Only then does a file go before the new ones are safe.
  const replaced = deleted.filter((path) => folders.includes(path));
  for (const path of replaced) await rm(inside(folder, path), { force: true });
  for (const path of folders) await mkdir(inside(folder, path), { recursive: true });
  for (const { path, contents } of files) await writeWhole(inside(folder, path), contents);
  for (const path of deleted) if (!replaced.includes(path)) await rm(inside(folder, path), { force: true });
}

export async function applyToDisk(folder: string, change: DiskChange): Promise<void> {
  if (change.kind === "makeFolder") {
    await mkdir(inside(folder, change.path), { recursive: true });
    return;
  }
  const from = Bun.file(inside(folder, change.from));
  if (!(await from.exists())) throw new Error(`There is no ${change.from} to copy`);
  // Whatever is already there may be the family's only copy.
  if (await Bun.file(inside(folder, change.to)).exists()) throw new Error(`${change.to} is already there`);
  await writeWhole(inside(folder, change.to), await from.bytes());
}

async function writeWhole(target: string, contents: Uint8Array) {
  await mkdir(dirname(target), { recursive: true });
  await Bun.write(target + UNFINISHED, contents);
  await rename(target + UNFINISHED, target);
}

function inside(folder: string, path: string): string {
  const target = join(folder, path);
  if (!target.startsWith(folder.endsWith(sep) ? folder : folder + sep)) throw new Error(`${path} is outside the disk`);
  return target;
}
