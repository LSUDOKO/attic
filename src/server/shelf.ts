import { cp, mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { type Disk, readDisk } from "../engine/disk";
import { Recipe } from "../workshop";
import { DISK_FOLDER, RECIPE_FILE } from "../workshop/local";
import { VERDICTS } from "../types";

/** What visitors may know about a program on the shelf. Its licence must allow us to show it. */
export const About = z.strictObject({
  title: z.string().min(1).max(80),
  what: z.string().min(1).max(400),
  author: z.string().min(1).max(120),
  year: z.string().max(20),
  licence: z.string().min(1).max(200),
  source: z.string().max(300),
  /** What to press first, in plain words. */
  hint: z.string().max(400),
  verdict: z.enum(VERDICTS),
  /** The repair that anyone may read. */
  repairId: z.string().nullable(),
  /** Its first screen, taken from a real run. */
  screen: z.strictObject({ png: z.string(), width: z.int(), height: z.int(), text: z.string().nullable() }).nullable(),
  /** The family's own words, once they have agreed to share them. */
  story: z.strictObject({ headline: z.string().max(120), words: z.string().max(1_000), who: z.string().max(120) }).optional(),
});
export type About = z.infer<typeof About>;
export type ShelfItem = About & { slug: string };

const ABOUT_FILE = "about.json";
export const SLUG = /^[a-z0-9-]{1,40}$/;
const VISITOR = /^[a-f0-9-]{36}$/;
const VISIT_MS = 24 * 60 * 60 * 1000;

/** Programs that anyone may open. Each visitor works on a copy of their own. */
export class Shelf {
  constructor(private readonly root: string) {}

  async list(): Promise<ShelfItem[]> {
    const names = (await readdir(join(this.root, "shelf")).catch(() => [])).filter((name) => SLUG.test(name));
    const items = await Promise.all(names.map(async (name) => ({ item: await this.about(name), added: await stat(join(this.root, "shelf", name, ABOUT_FILE)).then(({ mtimeMs }) => mtimeMs, () => 0) })));
    // In the order they were put there.
    return items.toSorted((a, b) => a.added - b.added).map(({ item }) => item).filter((item) => item !== null);
  }

  async about(slug: string): Promise<ShelfItem | null> {
    if (!SLUG.test(slug)) return null;
    const file = Bun.file(join(this.root, "shelf", slug, ABOUT_FILE));
    return (await file.exists()) ? { slug, ...About.parse(await file.json()) } : null;
  }

  /** Puts a finished machine, a folder with a disk and a recipe, on the shelf. */
  async add(slug: string, about: About, machine: string) {
    if (!SLUG.test(slug)) throw new Error("Not a shelf name");
    const target = join(this.root, "shelf", slug);
    const fresh = `${target}.new`;
    await rm(fresh, { recursive: true, force: true });
    await cp(machine, fresh, { recursive: true });
    await Bun.write(join(fresh, ABOUT_FILE), JSON.stringify(About.parse(about), null, 2));
    await rm(target, { recursive: true, force: true });
    await rename(fresh, target);
  }

  /** The visitor's own copy of the disk, made on their first visit. Null when there is no such program. */
  async visit(slug: string, visitor: string): Promise<{ folder: string; recipe: Recipe } | null> {
    if (!VISITOR.test(visitor) || !(await this.about(slug))) return null;
    const original = join(this.root, "shelf", slug);
    const folder = join(this.root, "visits", visitor, slug);
    if (!(await stat(folder).catch(() => null))) {
      const fresh = `${folder}.${crypto.randomUUID()}`;
      await mkdir(fresh, { recursive: true });
      await cp(join(original, DISK_FOLDER), fresh, { recursive: true });
      // Two tabs can get here together. The first copy wins.
      await rename(fresh, folder).catch(() => rm(fresh, { recursive: true, force: true }));
    }
    return { folder, recipe: await this.recipe(slug) };
  }

  /** The repaired disk as it stands on the shelf, and how to start it. */
  async repaired(slug: string): Promise<{ disk: Disk; recipe: Recipe }> {
    return { disk: await readDisk(join(this.root, "shelf", slug, DISK_FOLDER)), recipe: await this.recipe(slug) };
  }

  private async recipe(slug: string): Promise<Recipe> {
    return Recipe.parse(await Bun.file(join(this.root, "shelf", slug, RECIPE_FILE)).json()) as Recipe;
  }

  /** Forgets copies nobody has touched for a day. `inUse` protects the ones that are open. */
  async forgetOldVisits(inUse: (folder: string) => boolean, now = Date.now()) {
    const visits = join(this.root, "visits");
    for (const visitor of await readdir(visits).catch(() => [])) {
      const slugs = await readdir(join(visits, visitor));
      const folders = slugs.map((slug) => join(visits, visitor, slug));
      const touched = await Promise.all(folders.map(newest));
      if (folders.some(inUse) || touched.some((at) => at > now - VISIT_MS)) continue;
      await rm(join(visits, visitor), { recursive: true, force: true });
    }
  }
}

async function newest(folder: string): Promise<number> {
  const inside = await readdir(folder, { recursive: true });
  const times = await Promise.all([".", ...inside].map(async (path) => (await stat(join(folder, path)).catch(() => null))?.mtimeMs ?? 0));
  return Math.max(...times);
}
