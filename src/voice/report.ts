import type { Attempt } from "../repair/loop";
import type { RepairRow } from "../repair/store";
import { changeInWords, STOPPED } from "../repair/words";
import type { Verdict } from "../types";
import { MAX_SPOKEN } from "./deepgram";

export const RESULT: Record<Verdict, string> = {
  remembers: "It works, and it remembers.",
  responds: "It starts, and it answers the keyboard.",
  starts: "It starts, but it doesn't answer the keyboard.",
  dead: "It still doesn't start.",
};
const spoken = (text: string) => text.replace(/C:\\(\S+)/g, (_, path: string) => path.replaceAll("\\", ", ")).replace(/[“”]/g, "");
export const times = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** A finished repair in words to listen to. Code writes it from the log, so it can't claim anything that didn't happen. */
export function reportFor(repair: Pick<RepairRow, "title" | "verdict" | "stopped">, attempts: Attempt[]): string {
  const kept = attempts.filter(({ kept, change }) => kept && change).map(({ change }) => spoken(changeInWords(change!)));
  const back = attempts.filter(({ kept }) => !kept).length;
  const ending = repair.stopped && repair.stopped in STOPPED ? STOPPED[repair.stopped as keyof typeof STOPPED] : "This repair never finished.";
  return [
    `${repair.title}.`,
    repair.verdict ? RESULT[repair.verdict] : "",
    `Attic made ${times(attempts.length, "attempt")}${back > 0 ? `, and rolled back ${back}` : ""}.`,
    kept.length > 0 ? `This is what it changed. ${kept.join(". ")}.` : "It changed nothing.",
    repair.verdict === "remembers" ? "Attic typed a random word, saved it, threw that computer away, and found the word again on a new one. It did this twice." : ending,
  ].filter(Boolean).join(" ").slice(0, MAX_SPOKEN);
}
