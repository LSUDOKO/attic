import type { DiskFile } from "../types";

export type ProgramKind = "dos" | "windows-16" | "windows-32" | "os2";
export type Program = { path: string; kind: ProgramKind };

const DOS_EXTENDER = /DOS\/4G|DOS4GW|PMODE|CauseWay|DOS\/32A|WATCOM/i;

/** Says which system a file was made for, or null when it isn't a program. */
export function programKind({ path, contents }: DiskFile): ProgramKind | null {
  const extension = path.slice(path.lastIndexOf(".") + 1);
  if (extension === "BAT") return contents.length > 0 && !contents.includes(0) ? "dos" : null;
  if (extension !== "EXE" && extension !== "COM") return null;
  const view = Buffer.from(contents.buffer, contents.byteOffset, contents.byteLength);
  const mark = view.toString("latin1", 0, 2);
  // A .COM file has no header. It is loaded as it is, and must fit in one 64 KB segment.
  if (mark !== "MZ" && mark !== "ZM") return extension === "COM" && view.length > 0 && view.length <= 0xff00 ? "dos" : null;
  if (view.length < 0x40) return "dos";
  const newHeader = view.readUInt32LE(0x3c);
  if (newHeader < 0x40 || newHeader + 0x40 > view.length) return "dos";
  switch (view.toString("latin1", newHeader, newHeader + 2)) {
    case "PE":
      return "windows-32";
    case "NE":
      return view[newHeader + 0x36] === 1 ? "os2" : "windows-16";
    case "LX":
      return "os2";
    case "LE":
      // Large DOS programs use this format too, with a "DOS extender" in front.
      return DOS_EXTENDER.test(view.toString("latin1", 0, newHeader)) ? "dos" : "windows-16";
    default:
      return "dos";
  }
}

const NOT_THE_PROGRAM = /^(?:SETUP|INSTALL\w*|UNINST\w*|CONFIG\w*|README|READ|HELP|SETSOUND|SNDSETUP|PKUNZIP|PKZIP|UNZIP|ARJ|LHA|COMMAND|FORMAT|DOS4GW|CWSDPMI|MOUSE|REGISTER|ORDER|VENDOR|CATALOG)$/;

/** Guesses which DOS program a person would start. The owner can choose another. */
export function guessMain(files: DiskFile[], programs: Program[]): string | null {
  const dos = programs.filter((program) => program.kind === "dos").map(({ path }) => files.find((file) => file.path === path)!);
  const score = ({ path, contents }: DiskFile) => {
    const [name, extension] = path.slice(path.lastIndexOf("/") + 1).split(".") as [string, string];
    const folders = path.split("/");
    let points = Math.log2(contents.length + 1);
    if (NOT_THE_PROGRAM.test(name)) points -= 40;
    if (folders.at(-2)?.startsWith(name)) points += 8;
    points -= 4 * (folders.length - 1);
    if (extension === "BAT") {
      // A small batch file that starts one of the other programs is how many disks were meant to be used.
      const text = new TextDecoder("latin1").decode(contents).toUpperCase();
      const starts = dos.some((other) => other.path !== path && text.includes(other.path.slice(other.path.lastIndexOf("/") + 1).split(".")[0]!));
      points += starts ? 12 : -10;
    }
    return points;
  };
  return dos.toSorted((a, b) => score(b) - score(a) || (a.path < b.path ? -1 : 1))[0]?.path ?? null;
}
