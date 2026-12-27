import type { Facts } from "./manifest";

/**
 * Every word that the video adds to the pages. Say only what is true on the day it is rendered.
 * A caption line holds 74 characters, a note 112.
 */
const day = (at: number) => new Date(at).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" });
const count = ({ measured }: Facts, verdict: string) => measured.counts.find((each) => each.verdict === verdict)!;

export const text = (facts: Facts) => ({
  title: { name: "Attic", line: ["An agent that gets", "a dead DOS program", "running again"], note: "The screen is from a recorded repair, cut to its first lines." },
  home: { caption: "The disk survived, but no computer opens the program any more.", note: "Attic finds out what it needs. No voice and no music in this video." },
  repair: {
    note: `Shop Ledger is a test program we wrote. Replay of ${day(facts.repaired.startedAt)}, not real speed: it took ${facts.repaired.seconds} s.`,
    first: "Attempt 1. It crashes: this computer is too fast for it.",
    second: "Attempt 2. A known fix slows the computer down. It still crashes.",
    rollback: "The change did not help, so Attic rolls it back.",
    firstScreen: "Attempt 3. Slower again, and the old program opens.",
    done: "Every attempt is written down, with the ones that failed.",
  },
  proof: {
    note: "From the same recorded repair. No model was used in it, only known fixes.",
    save: `Does it work? Attic makes up a word, ${facts.repaired.words[0]}, and saves it.`,
    open: "Then it starts a new computer from the disk. The word is there.",
    twice: "It does this twice. Fixed rules in code decide, never a model.",
  },
  play: {
    note: "Shop Ledger in a browser, on a test computer. Real speed.",
    ready: "Now by hand. A repaired program opens in a web page.",
    typing: `A new customer: ${facts.name}.`,
    saved: "The program saves it.",
    reload: "The page is reloaded.",
    back: "The page is reloaded. Now ask for the list.",
    found: `The list still has ${facts.name}.`,
  },
  results: {
    counts: `${count(facts, "remembers").after} of ${facts.measured.programs} remember after a restart. With ordinary settings, ${count(facts, "remembers").before} did.`,
    countsNote: `${facts.measured.programs} free DOS programs, measured with known fixes only. ${facts.measured.model ? "" : "No model has been measured yet."}`,
    short: `${facts.measured.short} of ${facts.measured.programs} fell short. They are all listed, with what was seen.`,
    shortNote: "Not a blind test: we changed fixes and saving keys after a first run, then measured again.",
  },
  // After the deploy: put the address in `address`, and change `status` to what was really seen.
  end: { name: "Attic", line: ["The old program", "still runs"], status: "Designed for Fly.io Sprites.", address: "Deploy: [after deploy]" },
});
export type Text = ReturnType<typeof text>;
