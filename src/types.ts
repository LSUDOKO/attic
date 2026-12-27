import { z } from "zod";

/** The shapes every part of Attic shares. Anything that arrives as JSON is checked against them. */

export const VERDICTS = ["dead", "starts", "responds", "remembers"] as const;
export type Verdict = (typeof VERDICTS)[number];
export const isBetter = (a: Verdict, b: Verdict) => VERDICTS.indexOf(a) > VERDICTS.indexOf(b);

// One 8.3 name. No spaces or shell characters, because the path ends up in a DOS batch file.
const NAME = "[A-Z0-9_!#$&'()@^`{}~-]{1,8}(?:\\.[A-Z0-9_!#$&'()@^`{}~-]{1,3})?";
const DEVICE = /^(?:CON|PRN|AUX|NUL|CLOCK\$|COM[1-9]|LPT[1-9])(?:\.|$)/;
/** A path on drive C, written `FOLDER/FILE.EXT`. */
export const isDosPath = (path: string) =>
  path.length <= 64 && new RegExp(`^${NAME}(?:/${NAME})*$`).test(path) && !path.split("/").some((part) => DEVICE.test(part));

export const DosPath = z.string().transform((path) => path.toUpperCase().replaceAll("\\", "/")).refine(isDosPath, "not a DOS path");
export const Command = DosPath.refine((path) => /\.(?:EXE|COM|BAT)$/.test(path), "not a DOS program");

export const MachineConfig = z.strictObject({
  cycles: z.int().min(100).max(200_000),
  memoryMb: z.int().min(1).max(63),
  machine: z.enum(["svga_s3", "vgaonly", "ega", "cga", "tandy", "hercules"]),
  xms: z.boolean(),
  ems: z.boolean(),
  umb: z.boolean(),
  loadfix: z.boolean(),
  /** Has the memory helper that DJGPP programs look for. See engine/cwsdpmi. */
  dpmi: z.boolean(),
  sound: z.enum(["none", "sb16"]),
  // These become SET lines in a batch file, so both sides are limited to harmless characters.
  // The two that decide how DOS itself looks and starts would let a DOS prompt hide.
  env: z.record(z.string().regex(/^(?!(?:COMSPEC|PROMPT)$)[A-Z][A-Z0-9_]{0,15}$/), z.string().regex(/^[A-Za-z0-9:\\;., _-]{1,64}$/)),
  workDir: z.union([z.literal(""), DosPath]),
  command: Command,
});
export type MachineConfig = z.infer<typeof MachineConfig>;

export const DEFAULT_CONFIG: Omit<MachineConfig, "command"> = {
  cycles: 12_000,
  memoryMb: 16,
  machine: "svga_s3",
  xms: true,
  ems: true,
  umb: true,
  loadfix: false,
  dpmi: false,
  sound: "sb16",
  env: {},
  workDir: "",
};

/** What a person would try first: ordinary settings, started from the program's own folder. */
export const firstConfig = (command: string): MachineConfig => ({ ...DEFAULT_CONFIG, command, workDir: command.slice(0, Math.max(0, command.lastIndexOf("/"))) });

export const KEY_NAMES = [
  "enter", "escape", "tab", "backspace", "space", "up", "down", "left", "right", "home", "end", "pageup", "pagedown",
  "insert", "delete", "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "f10",
] as const;
const KEY = new RegExp(`^(?:(?:ctrl|alt|shift)\\+)?(?:${KEY_NAMES.join("|")}|[a-z0-9])$`);

export const KeyStep = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("text"), text: z.string().min(1).max(200).regex(/^[ -~]+$/) }),
  z.strictObject({ type: z.literal("key"), key: z.string().toLowerCase().regex(KEY) }),
  z.strictObject({ type: z.literal("waitFor"), text: z.string().min(1).max(80) }),
]);
export type KeyStep = z.infer<typeof KeyStep>;

const setField = <K extends keyof typeof MachineConfig.shape>(field: K) =>
  z.strictObject({ kind: z.literal("set"), field: z.literal(field), value: MachineConfig.shape[field] });

/** The only things a repair may do. A closed list, so every change can be explained and undone. */
export const Change = z.union([
  setField("cycles"), setField("memoryMb"), setField("machine"), setField("xms"), setField("ems"), setField("umb"),
  setField("loadfix"), setField("dpmi"), setField("sound"), setField("env"), setField("workDir"), setField("command"),
  z.strictObject({ kind: z.literal("makeFolder"), path: DosPath }),
  z.strictObject({ kind: z.literal("copyFile"), from: DosPath, to: DosPath }),
  z.strictObject({
    kind: z.literal("answerPrompt"),
    whenScreenHas: z.string().min(3).max(80),
    keys: z.array(KeyStep).min(1).max(20),
  }),
]);
export type Change = z.infer<typeof Change>;
export type Answer = Extract<Change, { kind: "answerPrompt" }>;

export type ScreenShot = {
  /** Exact text, or null when the program draws pictures instead of using a known character set. */
  text: string | null;
  width: number;
  height: number;
  /** The picture itself, as a base64 PNG. */
  png: string;
  /** Milliseconds since the machine started. */
  at: number;
};

/** A file on drive C. The path is a `DosPath`. */
export type DiskFile = { path: string; contents: Uint8Array };

/** One run of the program. Plain JSON, so it can also travel from the Desk to the Bench. */
export const RunJob = z.strictObject({
  config: MachineConfig,
  answers: z.array(z.strictObject({ kind: z.literal("answerPrompt"), whenScreenHas: z.string().min(3).max(80), keys: z.array(KeyStep).min(1).max(20) })).max(10),
  steps: z.array(KeyStep).max(60),
  /** Presses harmless keys at the end, to see whether the program answers. */
  probe: z.boolean(),
  /** The steps should save something, so give a slow save time to finish. */
  saves: z.boolean(),
  limitMs: z.int().min(1_000).max(120_000),
});
export type RunJob = z.infer<typeof RunJob>;

/** What code saw during one run. No opinions in here. */
export type Evidence = {
  /** The machine that ran. A proof only counts for the same one. */
  config: MachineConfig;
  answers: Answer[];
  /** The first screen is the one after start-up. Then there is one for each step or probe key. */
  screens: (ScreenShot & { after: string })[];
  /** Every file on the disk when the run ended. */
  files: string[];
  folders: string[];
  filesChanged: string[];
  /** The program ended, or a DOS prompt could be seen. */
  exitedToPrompt: boolean;
  /** A DOS prompt could be seen at any moment. Keys typed there prove nothing about the program. */
  promptSeen: boolean;
  /** COMMAND.COM was started after our first key. DOS may then have taken the keys, even with no prompt to see. */
  openedDos: boolean;
  /** It never drew anything, or it had to be killed. */
  hung: boolean;
  /** The first screen was still being used by the program at the end of a quiet wait. */
  stayed: boolean;
  /** How many steps worked. Fewer than were asked means a `waitFor` never came true or the program ended. */
  stepsDone: number;
  /** The probe key that changed something which did not change on its own, if any. */
  answeredTo: string | null;
};
