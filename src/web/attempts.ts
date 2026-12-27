import type { Attempt, DecidedBy } from "../repair/loop";
import type { RepairRow } from "../repair/store";
import type { Change } from "../types";

/** What the page shows about an attempt, worked out from the evidence and nothing else. */

export type Trying = { number: number; reason: string; decidedBy: DecidedBy; change: Change | null };
export type RepairEvent = ({ type: "trying" } & Trying) | { type: "attempt"; attempt: Attempt } | { type: "finished"; repair: RepairRow };

export const DECIDED: Record<DecidedBy, string> = {
  start: "First try",
  "known-fix": "Known fix",
  guess: "A guess",
  model: "Idea from the AI model",
  owner: "The owner's idea",
};

/** The last thing the program said, in its own words. */
export function lastWords(text: string | null | undefined): string {
  const lines = (text ?? "").replaceAll("\ufffd", " ").split("\n").map((line) => line.replace(/[^\x20-\x7e\u00a1-\u024f]+/g, " ").replace(/\s+/g, " ").trim()).filter((line) => /[A-Za-z]{2}/.test(line));
  return lines.at(-1)?.slice(0, 100) ?? "";
}

export function whatHappened({ evidence, proof, verdict }: Attempt): string {
  const words = lastWords(evidence.screens.at(-1)?.text);
  if (verdict === "remembers") return "It saved a random word, restarted from nothing, and found the word again. Twice.";
  if (proof?.failed) return proof.failed;
  if (verdict === "dead") {
    if (evidence.hung) return "The screen stayed empty, or it stopped answering.";
    return words ? `It gave up. The last thing on the screen: “${words}”` : "It gave up without a word.";
  }
  if (verdict === "responds") return "Its own screen came up, and it answered a key.";
  return "Its own screen came up, but no key changed anything.";
}

export const firstScreen = (attempt: Attempt) => attempt.evidence.screens[0] ?? null;
export const lastScreen = (attempt: Attempt) => attempt.evidence.screens.at(-1) ?? null;
export const asPicture = (shot: { png: string; width: number; height: number; text: string | null } | null) =>
  shot && { src: `data:image/png;base64,${shot.png}`, width: shot.width, height: shot.height, text: shot.text };

export type RepairState = { attempts: Attempt[]; trying: Trying | null; finished: RepairRow | null };
export const NOTHING_YET: RepairState = { attempts: [], trying: null, finished: null };

/** The server sends the whole past to every page that opens, so the same attempt can arrive twice. */
export function withEvent(state: RepairState, event: RepairEvent): RepairState {
  if (event.type === "finished") return { ...state, trying: null, finished: event.repair };
  if (event.type === "trying") return state.attempts.some((attempt) => attempt.number >= event.number) ? state : { ...state, trying: event };
  if (state.attempts.some((attempt) => attempt.number === event.attempt.number)) return state;
  const attempts = [...state.attempts, event.attempt].sort((a, b) => a.number - b.number);
  return { ...state, attempts, trying: state.trying && state.trying.number > event.attempt.number ? state.trying : null };
}

/** What the big screen does for one attempt. Each rollback is quicker than the one before. */
export type Moment = { show: "nothing" | "first" | "last" | "rewind"; ms: number; tag: boolean };
export function momentsFor(attempt: Attempt, failuresBefore: number): Moment[] {
  if (attempt.verdict === "dead") {
    const moments: Moment[] = [{ show: "last", ms: Math.max(700, 1_800 - failuresBefore * 400), tag: true }];
    if (!attempt.kept) moments.push({ show: "rewind", ms: Math.max(250, 900 - failuresBefore * 220), tag: true });
    return moments;
  }
  // The old program's first screen gets a pause before it, and two seconds alone.
  return [{ show: "nothing", ms: 1_000, tag: false }, { show: "first", ms: 2_000, tag: false }, { show: "last", ms: 600, tag: true }];
}
