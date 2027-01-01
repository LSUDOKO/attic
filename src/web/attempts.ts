import type { Attempt, DecidedBy } from "../repair/loop";
import type { RepairRow } from "../repair/store";
import { changeInWords } from "../repair/words";
import type { Change } from "../types";

/** What the page shows about an attempt, worked out from the evidence and nothing else. */

export type Trying = { number: number; reason: string; decidedBy: DecidedBy; change: Change | null };
export type RepairEvent = ({ type: "trying" } & Trying) | { type: "attempt"; attempt: Attempt } | { type: "finished"; repair: RepairRow };

export const DECIDED: Record<DecidedBy, string> = {
  start: "First try",
  "known-fix": "Known fix",
  memory: "Remembered from an earlier repair",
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
  const moments: Moment[] = attempt.verdict === "dead"
    ? [{ show: "last", ms: Math.max(700, 1_800 - failuresBefore * 400), tag: true }]
    // The old program's first screen gets a pause before it, and two seconds alone.
    : [{ show: "nothing", ms: 1_000, tag: false }, { show: "first", ms: 2_000, tag: false }, { show: "last", ms: 600, tag: true }];
  if (!attempt.kept) moments.push({ show: "rewind", ms: Math.max(250, 900 - failuresBefore * 220), tag: true });
  return moments;
}

export const failuresIn = (attempts: Attempt[]) => attempts.filter(({ verdict, kept }) => verdict === "dead" || !kept).length;
/** Where stepping to an attempt lands: on its result, not on the empty pause before it. */
export const playedAt = (attempt: Attempt) => momentsFor(attempt, 0).findIndex(({ tag }) => tag);
export const secondsToPlay = (attempts: Attempt[]) =>
  Math.round(attempts.flatMap((attempt, at) => momentsFor(attempt, failuresIn(attempts.slice(0, at)))).reduce((sum, { ms }) => sum + ms, 0) / 1000);

export const positionOf = (attempt: Attempt, total: number | null) => `Attempt ${attempt.number}${total === null ? "" : ` of ${total}`}`;
export const whatWasTried = ({ change, decidedBy }: Pick<Attempt, "change" | "decidedBy">) =>
  change ? `${changeInWords(change)}.` : decidedBy === "start" ? "Started it as it is." : decidedBy === "memory" ? "Tried keys that saved a record before." : "Tried a new way to save a record.";

export function captionFor(attempt: Attempt, show: Moment["show"]): string {
  if (show === "rewind") return "Rolling back. The computer is put back as it was before this attempt.";
  const { screens } = attempt.evidence;
  const seen = show === "nothing" ? "" : show === "first" ? "This is its first screen."
    : attempt.verdict === "dead" && screens.at(-1)?.text?.trim() === "" ? "The screen stayed empty."
    : attempt.verdict === "dead" || screens.length < 2 ? "This is the last thing on the screen." : `Then Attic pressed ${screens.at(-1)!.after}.`;
  return `${whatWasTried(attempt)} ${seen}`.trim();
}
