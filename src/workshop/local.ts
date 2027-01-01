import { cp, mkdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { applyToDisk, writeChanges } from "../engine/disk";
import { runJob } from "../engine/job";
import type { Workshop } from "./index";

/** Where each family's copy lives, and the file that says how to start it. */
export const familyFolder = (root: string, name: string) => join(root, "family", name);
export const RECIPE_FILE = "recipe.json";
export const DISK_FOLDER = "disk";

const NAME = /^[a-z0-9-]{1,64}$/;

/** Keeps everything under `root`. A checkpoint is a full copy of the disk folder. */
export function localWorkshop(root: string, bench = "bench"): Workshop {
  const disk = join(root, bench, DISK_FOLDER);
  const saved = join(root, bench, "checkpoints");
  let count = 0;

  /** Swaps a finished copy into place, so a crash half-way never leaves a mixture. */
  async function replace(target: string, fill: (fresh: string) => Promise<unknown>) {
    const fresh = `${target}.new`;
    const old = `${target}.old`;
    await rm(fresh, { recursive: true, force: true });
    await rm(old, { recursive: true, force: true });
    await mkdir(fresh, { recursive: true });
    await fill(fresh);
    await rename(target, old).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
    await rename(fresh, target);
    await rm(old, { recursive: true, force: true });
  }

  return {
    load: (files) => replace(disk, (fresh) => writeChanges(fresh, { files, folders: [], deleted: [] })),

    async checkpoint(label) {
      const id = `${++count}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`.slice(0, 64);
      await replace(join(saved, id), (fresh) => cp(disk, fresh, { recursive: true }));
      return id;
    },

    async restore(id) {
      if (!NAME.test(id)) throw new Error("Not a checkpoint name");
      await stat(join(saved, id));
      await replace(disk, (fresh) => cp(join(saved, id), fresh, { recursive: true }));
    },

    async change(changes) {
      for (const change of changes) await applyToDisk(disk, change);
    },

    run: (job) => runJob(disk, job),

    canHandOver: true,

    async handOver(name, recipe) {
      if (!NAME.test(name)) throw new Error("Not a family name");
      const target = familyFolder(root, name);
      if (await stat(target).catch(() => null)) throw new Error(`${name} already has a machine`);
      await replace(target, async (fresh) => {
        await cp(disk, join(fresh, DISK_FOLDER), { recursive: true });
        await Bun.write(join(fresh, RECIPE_FILE), JSON.stringify(recipe, null, 2));
      });
      return { url: `/family/${name}` };
    },

    async forget(name) {
      if (!NAME.test(name)) throw new Error("Not a family name");
      await rm(familyFolder(root, name), { recursive: true, force: true });
    },
  };
}
