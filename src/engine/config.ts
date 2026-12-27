import type { MachineConfig } from "../types";

// Drive C is the person's disk. Drive Y holds only our own helpers, so they never appear on C.
export const USER_FOLDER = "C";
export const HELPER_FOLDER = "SYS";
export const STARTED = "STARTED";
export const ENDED = "ENDED";
/** One byte for each time a program opened DOS. See watch.asm. */
export const SHELLS = "SHELLS";

// sti / hlt / jmp back. Runs once the program has ended, so nobody ever gets a DOS prompt.
export const WATCH_PROGRAM = await Bun.file(new URL("./watch.com", import.meta.url)).bytes();
export const DPMI_PROGRAM = await Bun.file(new URL("./cwsdpmi/CWSDPMI.EXE", import.meta.url)).bytes();
export const HALT_PROGRAM = new Uint8Array([0xfb, 0xf4, 0xeb, 0xfc]);

const onOff = (value: boolean) => (value ? "true" : "false");
const dos = (path: string) => path.replaceAll("/", "\\");

export function dosboxConf(config: MachineConfig, folders: string[] = []): string {
  const command = `C:\\${dos(config.command)}`;
  return [
    "[dosbox]", `machine=${config.machine}`, `memsize=${config.memoryMb}`,
    "[dos]", `xms=${onOff(config.xms)}`, `ems=${onOff(config.ems)}`, `umb=${onOff(config.umb)}`,
    "[cpu]", "core=auto", `cycles=${config.cycles}`,
    "[sblaster]", `sbtype=${config.sound}`,
    "[autoexec]", "@echo off", `mount c ${USER_FOLDER}`, `mount y ${HELPER_FOLDER}`,
    ...folders.map((folder) => `mkdir C:\\${dos(folder)}`),
    ...(config.dpmi ? ["set PATH=Z:\\;Y:\\"] : []),
    ...Object.entries(config.env).map(([name, value]) => `set ${name}=${value}`),
    "Y:\\WATCH.COM", "c:", ...(config.workDir ? [`cd \\${dos(config.workDir)}`] : []),
    ...(config.loadfix ? ["loadfix"] : []),
    "cls", `echo.>Y:\\${STARTED}`,
    config.command.endsWith(".BAT") ? `call ${command}` : command,
    `echo.>Y:\\${ENDED}`, "Y:\\HALT.COM", "",
  ].join("\n");
}
