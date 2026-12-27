import { Machine } from "../src/engine/machine";
import { DEFAULT_CONFIG, type DiskFile, type KeyStep, type MachineConfig } from "../src/types";

/** Each version of tests/programs/shop.asm. The names are explained at the top of that file. */
export type Program =
  | "LEDGER" | "TOOFAST" | "FOLDER" | "EMS" | "LOWMEM" | "ASK" | "FREEZE"
  | "NOSAVE" | "BLANKS" | "HIDDEN" | "FILENAME" | "QUITS" | "SHELL" | "DIRNAME"
  | "LATE" | "HEADER" | "ONQUIT" | "SLOWQUIT" | "KEEPOPEN" | "CLOCK" | "ASLEEP" | "PANEL" | "CURSOR";

export async function programFile(program: Program): Promise<DiskFile> {
  const contents = new Uint8Array(await Bun.file(new URL(`./programs/${program}.COM`, import.meta.url)).arrayBuffer());
  return { path: `${program}.COM`, contents };
}

export const text = (value: string): KeyStep => ({ type: "text", text: value });
export const press = (key: string): KeyStep => ({ type: "key", key });
export const waitFor = (value: string): KeyStep => ({ type: "waitFor", text: value });

export async function startProgram(program: Program, more: Partial<MachineConfig> & { folders?: string[]; disk?: DiskFile[] } = {}) {
  const { folders, disk = [], ...config } = more;
  return Machine.start({
    config: { ...DEFAULT_CONFIG, ...config, command: `${program}.COM` },
    files: [await programFile(program), ...disk],
    folders,
    timeLimitMs: 25_000,
  });
}
