import { z } from "zod";
import { ProofPlan } from "../src/repair/proof";
import type { DiskFile } from "../src/types";
import { LEDGERS } from "./ledgers";
import list from "./programs.json";

/** The programs that Attic is measured on. Chosen, with their ways to save, before Attic ran any of them. */
export const Program = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  version: z.string(),
  kind: z.enum(["editor", "tool", "game"]),
  author: z.string().min(1),
  what: z.string(),
  licence: z.string().min(1),
  /** The file in the source that states the licence. */
  licenceFrom: z.string().min(1),
  source: z.url(),
  commit: z.string().regex(/^[a-f0-9]{40}$/),
  files: z.int(),
  bytes: z.int(),
  /** Of a list with the checksum and name of each file, sorted by name. */
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  /** The same once the names are as DOS sees them, when that is different. */
  sha256Dos: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  program: z.string(),
  savesNothing: z.boolean(),
  plan: ProofPlan.optional(),
});
export type Program = z.infer<typeof Program>;
export const PROGRAMS: Program[] = z.array(Program).parse(list);

/** Sources and notes that a person who installs the program wouldn't have on their disk. */
export const isPackaging = (path: string) => /^(?:SOURCE|APPINFO|LINKS|BATLINKS|NLS|LICENSE|\.)/i.test(path) || /\.md$/i.test(path);
export const FILES = new URL("./files/", import.meta.url).pathname;

export function checksumOf(files: { path: string; contents: Uint8Array }[]): string {
  const hash = (data: string | Uint8Array) => new Bun.CryptoHasher("sha256").update(data).digest("hex");
  const sorted = files.toSorted((a, b) => Buffer.compare(Buffer.from(a.path), Buffer.from(b.path)));
  return hash(sorted.map(({ path, contents }) => `${hash(contents)}  ${path}\n`).join(""));
}

export type FreeProgram = {
  title: string; program: string; plan?: ProofPlan; savesNothing: boolean;
  /** Nothing else was there, not even a folder around it, whose name could be the family's own. */
  exact: boolean;
};

/**
 * The free program that this disk is, or null. Every file must be the very one on our list and nothing may be added,
 * so a family's own disk can never pass for one, whatever it is called.
 */
export async function freeProgram(files: DiskFile[]): Promise<FreeProgram | null> {
  // A zip often holds the folder itself.
  const folder = `${files[0]?.path.split("/")[0]}/`;
  for (const top of files.every(({ path }) => path.startsWith(folder)) ? ["", folder] : [""]) {
    const sum = checksumOf(files.map(({ path, contents }) => ({ path: path.slice(top.length), contents })));
    const exact = top === "";
    const found = PROGRAMS.find(({ sha256, sha256Dos }) => sum === sha256 || sum === sha256Dos);
    if (found) return { title: found.title, program: top + found.program.toUpperCase(), plan: found.plan, savesNothing: found.savesNothing, exact };
    for (const { title, program, files, plan } of LEDGERS) if (checksumOf(await files()) === sum) return { title, program: top + program, plan, savesNothing: false, exact };
  }
  return null;
}
