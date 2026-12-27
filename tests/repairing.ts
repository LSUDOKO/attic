import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Disk, readDisk } from "../src/engine/disk";
import { type Outcome, repair, type RepairOptions } from "../src/repair/loop";
import { DEFAULT_CONFIG, type MachineConfig } from "../src/types";
import { localWorkshop } from "../src/workshop/local";
import { type Program, programFile } from "./programs";

/** Repairs one of our test programs in a folder of its own, and returns what is left on the disk. */
export async function repaired(
  program: Program, options: Partial<Omit<RepairOptions, "config">> & { config?: Partial<MachineConfig> } = {},
): Promise<Outcome & { disk: Disk }> {
  const root = await mkdtemp(join(tmpdir(), "attic-repair-"));
  try {
    const workshop = localWorkshop(root);
    const command = `${program}.COM`;
    await workshop.load([await programFile(program)]);
    const outcome = await repair({ workshop, programs: [command], files: [command], ...options, config: { ...DEFAULT_CONFIG, ...options.config, command } });
    return { ...outcome, disk: await readDisk(join(root, "bench/disk")) };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
