import { Change, KeyStep } from "../types";
import type { Attempt, StopReason } from "./loop";

/** Plain words for what a machine did, for the page, the spoken report and the owner's own keys. */

const SETTINGS: Record<Extract<Change, { kind: "set" }>["field"], (value: never) => string> = {
  cycles: (value: number) => `Set the speed to ${value.toLocaleString("en")} cycles`,
  memoryMb: (value: number) => `Gave it ${value} MB of memory`,
  machine: (value: string) => `Put in a ${{ svga_s3: "Super VGA", vgaonly: "plain VGA", ega: "EGA", cga: "CGA", tandy: "Tandy", hercules: "Hercules" }[value]} graphics card`,
  xms: (on: boolean) => `Turned extended memory ${on ? "on" : "off"}`,
  ems: (on: boolean) => `Turned expanded memory ${on ? "on" : "off"}`,
  umb: (on: boolean) => `Turned upper memory ${on ? "on" : "off"}`,
  loadfix: (on: boolean) => (on ? "Kept it out of the first 64 KB of memory" : "Let it use the first 64 KB of memory"),
  dpmi: (on: boolean) => (on ? "Gave it the memory helper CWSDPMI" : "Took away the memory helper CWSDPMI"),
  sound: (value: string) => (value === "none" ? "Took out the sound card" : "Put in a Sound Blaster 16"),
  env: (value: Record<string, string>) => `Set ${Object.entries(value).map(([name, text]) => `${name}=${text}`).join(", ") || "no variables"}`,
  workDir: (value: string) => `Started it from C:\\${value.replaceAll("/", "\\")}`,
  command: (value: string) => `Started ${value.replaceAll("/", "\\")} instead`,
};

const path = (value: string) => `C:\\${value.replaceAll("/", "\\")}`;

export function changeInWords(change: Change): string {
  if (change.kind === "set") return SETTINGS[change.field](change.value as never);
  if (change.kind === "makeFolder") return `Made the folder ${path(change.path)}`;
  if (change.kind === "copyFile") return `Copied ${path(change.from)} to ${path(change.to)}`;
  return `Answered “${change.whenScreenHas}” with ${change.keys.map(stepInWords).join(", ")}`;
}

export const stepInWords = (step: KeyStep) =>
  step.type === "text" ? `typed “${step.text}”` : step.type === "key" ? `pressed ${step.key}` : `waited for “${step.text}”`;

export const STOPPED: Record<StopReason, string> = {
  remembers: "It types, saves, restarts and still knows the word. It works.",
  "nothing to save": "It answers the keyboard. It has nothing to save, so that is as much as can be shown.",
  "no way to check saving": "It answers the keyboard. Nobody has shown Attic how to save a record in it yet, so saving isn't proved.",
  "attempt limit": "Attic used all its attempts and stopped.",
  "time limit": "Attic ran out of time and stopped.",
  "nothing left to try": "Attic has nothing left to try.",
  "stopped by the owner": "The owner stopped this repair.",
};

/** The one screen that stands for an attempt: its last words if it gave up, and its own first screen if it came up. */
export const restingScreen = ({ verdict, evidence: { screens } }: Attempt) => (verdict === "dead" ? screens.at(-1) : screens[0]) ?? null;

export class BadSteps extends Error {}

/** Reads keys that a person wrote, one on each line: `wait Choose:`, `type 1`, `press enter`. */
export function readSteps(lines: string): KeyStep[] {
  return lines.split(/\r?\n/).filter((line) => line.trim()).map((line) => {
    const [, verb = "", rest = ""] = line.trimStart().match(/^(\S+) ?(.*)$/)!;
    const step = { wait: { type: "waitFor", text: rest }, type: { type: "text", text: rest }, press: { type: "key", key: rest.trim() } }[verb.toLowerCase()];
    const parsed = KeyStep.safeParse(step);
    if (!parsed.success) throw new BadSteps(`Attic can't read “${line.trim()}”. Start each line with wait, type or press.`);
    return parsed.data;
  });
}
