import type { Change, Evidence, MachineConfig } from "../types";

/** What is known when a fix is chosen. */
export type Situation = {
  config: MachineConfig;
  evidence: Evidence;
  /** The DOS programs on the disk, as paths. */
  programs: string[];
};
export type Fix = { change: Change; reason: string };

type KnownFailure = {
  /** Looked for in the text of every screen of the last run. */
  message: RegExp;
  fixes(match: RegExpMatchArray, situation: Situation): Fix[];
};

const set = <K extends keyof MachineConfig>(field: K, value: MachineConfig[K]) => ({ kind: "set", field, value }) as Change;
const folderOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
const slower = ({ config }: Situation, why: string): Fix[] =>
  [6_000, 3_000, 1_000, 300].filter((cycles) => cycles < config.cycles).map((cycles) => ({ change: set("cycles", cycles), reason: `${why} Slow it down to ${cycles} cycles.` }));

const DOS_NAME = "[A-Z0-9_!#$&'()@^`{}~-]{1,8}";

/** Failures many old programs share, with what usually cures each one. The first that matches is tried first. */
const KNOWN: KnownFailure[] = [
  {
    message: /Runtime error 200\b|divide (?:error|overflow)|division by zero/i,
    fixes: (_, now) => slower(now, "The program timed the computer and the answer was too big, which happens on a fast CPU."),
  },
  {
    message: /\bDPMI\b|csdpmi/i,
    fixes: (_, { config }) => (config.dpmi ? [] : [{ change: set("dpmi", true), reason: "It was built to share memory through a small helper, CWSDPMI, which isn't on the disk. Lend it one." }]),
  },
  {
    message: /Packed file is corrupt/i,
    fixes: () => [{ change: set("loadfix", true), reason: "A packed program fails like this when it is loaded into the first 64 KB of memory. Load it higher." }],
  },
  {
    message: /expanded memory|\bEMS\b|\bEMM(?:386)?\b/i,
    fixes: (_, { config }) => [{ change: set("ems", !config.ems), reason: config.ems ? "It complains about expanded memory while there is some. Take it away." : "It asks for expanded memory. Add it." }],
  },
  {
    message: /extended memory|\bXMS\b|HIMEM/i,
    fixes: (_, { config }) => [
      { change: set("xms", !config.xms), reason: config.xms ? "It complains about extended memory while there is some. Take it away." : "It asks for extended memory. Add it." },
      ...(config.memoryMb < 32 ? [{ change: set("memoryMb", 32), reason: "It asks for more extended memory. Give it 32 MB." }] : []),
    ],
  },
  {
    message: /(?:not enough|insufficient|out of) (?:free |conventional |available )?memory/i,
    fixes: (_, { config }) => [
      ...(config.loadfix ? [{ change: set("loadfix", false), reason: "It ran out of memory. Give back the 64 KB held by loadfix." }] : []),
      ...(config.memoryMb > 4 ? [{ change: set("memoryMb", 4), reason: "Old programs can miscount a large memory and see too little. Use 4 MB." }] : []),
      ...(config.umb ? [{ change: set("umb", false), reason: "It miscounts memory. Turn upper memory off." }] : []),
      ...(config.memoryMb < 32 ? [{ change: set("memoryMb", 32), reason: "It ran out of memory. Give it 32 MB." }] : []),
    ],
  },
  {
    // DOS says "path not found" for a missing folder. Create it, and any folder above it.
    message: new RegExp(`(?:path|directory|folder)[^\\n]{0,40}?C:\\\\((?:${DOS_NAME}\\\\)*${DOS_NAME})|C:\\\\((?:${DOS_NAME}\\\\)*${DOS_NAME})(?![A-Z0-9.\\\\])[^\\n]{0,40}(?:not found|missing|does not exist)`, "i"),
    fixes: (match) => {
      const path = (match[1] ?? match[2])!.toUpperCase().replaceAll("\\", "/");
      return [{ change: { kind: "makeFolder", path }, reason: `It looks for the folder C:\\${path.replaceAll("/", "\\")}, which isn't there. Make it.` }];
    },
  },
  {
    message: new RegExp(`(${DOS_NAME}\\.[A-Z0-9_]{1,3})[^\\n]{0,40}(?:not found|missing)|(?:cannot|can't|could not|unable to) (?:find|open|load)[^\\n]{0,40}?(${DOS_NAME}\\.[A-Z0-9_]{1,3})|not found[^\\n]{0,10}?(${DOS_NAME}\\.[A-Z0-9_]{1,3})`, "i"),
    fixes: (match, { config, evidence }) => {
      const name = (match[1] ?? match[2] ?? match[3])!.toUpperCase();
      const found = evidence.files.filter((path) => path === name || path.endsWith(`/${name}`));
      return found.filter((path) => folderOf(path) !== config.workDir).map((path) => ({
        change: set("workDir", folderOf(path)), reason: `It can't find ${name}, but the disk has it in C:\\${folderOf(path).replaceAll("/", "\\")}. Start there.`,
      }));
    },
  },
  {
    message: /(?:requires?|needs?|must have|only (?:works|runs) (?:on|with))[^\n]{0,30}\b(VGA|EGA|CGA|Hercules|Tandy)\b/i,
    fixes: (match) => {
      const machine = ({ vga: "vgaonly", ega: "ega", cga: "cga", hercules: "hercules", tandy: "tandy" } as const)[match[1]!.toLowerCase() as "vga"];
      return [{ change: set("machine", machine), reason: `It asks for a ${match[1]} screen.` }];
    },
  },
  {
    message: /\bSET\s+([A-Z][A-Z0-9_]{0,15})=([A-Z0-9:\\;._-]{1,64})/i,
    fixes: (match, { config }) => [{
      change: set("env", { ...config.env, [match[1]!.toUpperCase()]: match[2]! }), reason: `It asks for the setting ${match[1]!.toUpperCase()}.`,
    }],
  },
  {
    message: /sound ?(?:blaster|card)[^\n]{0,40}(?:not (?:found|detected)|error|fail)/i,
    fixes: (_, { config }) => [{ change: set("sound", config.sound === "none" ? "sb16" : "none"), reason: "It has trouble with the sound card. Change it." }],
  },
];

const question = (line: string, key: "y" | "n"): Fix => ({
  change: { kind: "answerPrompt", whenScreenHas: line, keys: [{ type: "key", key }] },
  reason: `It waits for an answer to "${line}". Say ${key === "y" ? "yes" : "no"}.`,
});

/** Every fix the table has for this situation, best first. */
export function knownFixes(now: Situation): Fix[] {
  const text = now.evidence.screens.map((screen) => screen.text ?? "").join("\n");
  const fixes = KNOWN.flatMap(({ message, fixes }) => {
    const match = text.match(message);
    return match ? fixes(match, now) : [];
  });
  // Only the first screen counts here. Later ones were caused by our own keys.
  const first = now.evidence.screens[0]?.text ?? "";
  const asked = first.split("\n").map((line) => line.trim()).findLast((line) => /\(?\bY\s*\/\s*N\b\)?/i.test(line));
  if (asked && !now.evidence.exitedToPrompt) {
    const line = asked.replaceAll("\ufffd", "").trim().slice(0, 80);
    fixes.push(question(line, "y"), question(line, "n"));
  }
  const pause = first.match(/(?:press|hit|strike) (?:any|a) key[^\n]{0,30}/i);
  if (pause && !now.evidence.exitedToPrompt) {
    const line = pause[0].replaceAll("\ufffd", "").trim();
    fixes.push({ change: { kind: "answerPrompt", whenScreenHas: line, keys: [{ type: "key", key: "enter" }] }, reason: `It waits at "${line}". Press Enter.` });
  }
  return fixes;
}

/** With no message to go on, these are guesses, and they say so. */
export function guesses(now: Situation): Fix[] {
  if (now.evidence.stayed) return [];
  const { config, programs } = now;
  const own = folderOf(config.command);
  const guess = (change: Change, what: string): Fix => ({ change, reason: `Nothing on the screen says why. Guess: ${what}` });
  return [
    ...(config.workDir !== own ? [guess(set("workDir", own), "start it in its own folder.")] : []),
    ...(config.cycles > 3_000 ? [guess(set("cycles", 3_000), "the computer is too fast.")] : []),
    ...(config.loadfix ? [] : [guess(set("loadfix", true), "it can't run in the first 64 KB of memory.")]),
    ...(config.ems ? [guess(set("ems", false), "expanded memory confuses it.")] : []),
    ...(config.machine === "vgaonly" ? [] : [guess(set("machine", "vgaonly"), "it needs an ordinary VGA screen.")]),
    ...programs.filter((path) => path !== config.command).slice(0, 2).map((path) => guess(set("command", path), `${path} is the program to start.`)),
  ];
}
