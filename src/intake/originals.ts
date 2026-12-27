import { chmod, mkdir, readdir } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import type { DiskFile } from "../types";

/** SHA-256 of every original file, by DOS path. */
export type Checksums = Record<string, string>;

const sha256 = (contents: Uint8Array) => new Bun.CryptoHasher("sha256").update(contents).digest("hex");

/** Writes the originals once, read-only. Every repair starts from a copy of these. */
export async function keepOriginals(folder: string, files: DiskFile[]): Promise<Checksums> {
  if ((await readdir(folder).catch(() => [])).length > 0) throw new Error(`${folder} already holds originals`);
  const sums: Checksums = {};
  for (const { path, contents } of files) {
    const target = join(folder, path);
    await mkdir(dirname(target), { recursive: true });
    await Bun.write(target, contents);
    await chmod(target, 0o444);
    sums[path] = sha256(contents);
  }
  return sums;
}

/** The paths that no longer match. An empty list means the originals are exactly as they arrived. */
export async function changedOriginals(folder: string, sums: Checksums): Promise<string[]> {
  const now = new Map<string, string>();
  for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    now.set(relative(folder, path), sha256(await Bun.file(path).bytes()));
  }
  return [...new Set([...Object.keys(sums), ...now.keys()])].filter((path) => sums[path] !== now.get(path)).sort();
}
