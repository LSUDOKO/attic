import { type DiskFile, isDosPath } from "../types";
import { isFloppy, readFloppy } from "./floppy";
import { guessMain, type Program, programKind } from "./identify";
import { Budget, MAX_BYTES, type RawFile, Refused } from "./limits";
import { isZip, readZip } from "./zip";

export { MAX_BYTES, MAX_FILES, type RawFile, Refused } from "./limits";
export type { Program, ProgramKind } from "./identify";

export type Disk = {
  files: DiskFile[];
  programs: Program[];
  /** The DOS program most likely to be the one, or null when there is none. */
  main: string | null;
  /** Files left out, because DOS could never have opened a name like that. */
  leftOut: string[];
};

const HIDDEN_BY_MODERN_COMPUTERS = /(?:^|\/)(?:__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini|\.Trashes|\.fseventsd|\.Spotlight-V100|System Volume Information)(?:\/|$)/i;

/** Turns whatever the owner brought, a folder, a zip or a floppy image, into files for drive C. */
export function intake(upload: RawFile[]): Disk {
  const budget = new Budget();
  const single = upload.length === 1 ? upload[0]! : null;
  let raw = single ? unpack(single, budget) : upload;
  if (raw === upload) for (const file of upload) budget.take(file.contents.length);
  // A zip often holds just the image of the floppy.
  else if (raw.length === 1 && isFloppy(raw[0]!.contents)) raw = readFloppy(raw[0]!.contents, budget);

  const { files, leftOut } = toDosNames(raw.filter((file) => !HIDDEN_BY_MODERN_COMPUTERS.test(file.path)));
  if (files.length === 0) throw new Refused("There are no files here that DOS could open.");
  const programs = files.flatMap((file) => {
    const kind = programKind(file);
    return kind ? [{ path: file.path, kind }] : [];
  });
  return { files, programs, main: guessMain(files, programs), leftOut };
}

function unpack(file: RawFile, budget: Budget): RawFile[] {
  if (file.contents.length > MAX_BYTES) throw new Refused("This file is too big.");
  if (isZip(file.contents)) return readZip(file.contents, budget);
  if (/\.(?:img|ima|flp|dsk|vfd)$/i.test(file.path)) return readFloppy(file.contents, budget);
  budget.take(file.contents.length);
  return [file];
}

function toDosNames(raw: RawFile[]): { files: DiskFile[]; leftOut: string[] } {
  const paths = raw.map(({ path }) => safePath(path));
  // A modern folder around everything, such as "Dad's floppy", is not part of the disk.
  const wrapper = paths[0]?.split("/")[0];
  const wrapped = paths.length > 0 && !isDosPath(wrapper!.toUpperCase()) && paths.every((path) => path.startsWith(`${wrapper}/`));
  const files = new Map<string, DiskFile>();
  const leftOut: string[] = [];
  raw.forEach(({ contents }, i) => {
    const original = wrapped ? paths[i]!.slice(wrapper!.length + 1) : paths[i]!;
    const path = original.toUpperCase();
    if (!isDosPath(path)) return void leftOut.push(original);
    if (files.has(path)) throw new Refused(`Two files would have the same DOS name: ${path}`);
    files.set(path, { path, contents });
  });
  for (const path of files.keys()) {
    const parts = path.split("/");
    for (let depth = 1; depth < parts.length; depth++) {
      const folder = parts.slice(0, depth).join("/");
      if (files.has(folder)) throw new Refused(`${folder} is both a file and a folder.`);
    }
  }
  return { files: [...files.values()], leftOut };
}

function safePath(path: string): string {
  const parts = path.replaceAll("\\", "/").replace(/^\.\//, "").split("/");
  if (path.includes("\0") || /^[A-Za-z]:/.test(path) || parts.some((part) => part === "" || part === "." || part === "..")) {
    throw new Refused(`This archive tries to write outside its own folder: ${JSON.stringify(path)}`);
  }
  return parts.join("/");
}
