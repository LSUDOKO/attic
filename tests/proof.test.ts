import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runJob } from "../src/engine/job";
import { Proof, type ProofPlan } from "../src/repair/proof";
import { DEFAULT_CONFIG, type KeyStep } from "../src/types";
import { judged, LEDGER_PLAN } from "./judging";
import { press, programFile, text, waitFor } from "./programs";

/** Swaps the way a record is reopened. */
const opening = (...open: KeyStep[]): ProofPlan => ({ ...LEDGER_PLAN, open });

describe("a program that only pretends to save never reaches remembers", () => {
  const cheats: [string, string, ProofPlan, RegExp][] = [
    ["says it saved and writes nothing", "NOSAVE.COM", LEDGER_PLAN, /No file on the disk changed/],
    ["writes a record without the word", "BLANKS.COM", LEDGER_PLAN, /not on the screen/],
    ["saves the word but never shows it", "HIDDEN.COM", LEDGER_PLAN, /not on the screen/],
    ["puts the word in a file name", "FILENAME.COM", LEDGER_PLAN, /file name/],
    ["shows it only before the restart", "LEDGER.COM", opening(waitFor("Choose:")), /not on the screen/],
    ["types the word at a DOS prompt", "SHELL.COM", {
      save: [waitFor("Choose:"), text("s"), waitFor("C:\\>"), text("echo {{TOKEN}}> X.TXT"), press("enter")],
      open: [waitFor("Choose:"), text("s"), waitFor("C:\\>"), text("type x.txt"), press("enter")],
      token: { letters: "any", length: 8 },
    }, /DOS prompt/],
    ["quits first and types after the end", "LEDGER.COM", {
      save: [waitFor("Choose:"), text("q"), text("echo {{TOKEN}}> X.TXT"), press("enter")],
      open: [],
      token: { letters: "any", length: 8 },
    }, /stopped working at step 3/],
    ["asks for keys that never work", "LEDGER.COM", opening(waitFor("No such text")), /stopped working at step 1/],
  ];
  test.concurrent.each(cheats)("%s", async (_, command, plan, reason) => {
    const { verdict, proof } = await judged(command, plan);
    expect(verdict).not.toBe("remembers");
    expect(proof!.passed).toBe(false);
    expect(proof!.failed).toMatch(reason);
  }, 60_000);

  test.concurrent("one lucky round is not enough", async () => {
    // Loses its data file after the first restart, so only the first word survives.
    let runs = 0;
    const folder = await mkdtemp(join(tmpdir(), "attic-once-"));
    try {
      await Bun.write(join(folder, "LEDGER.COM"), (await programFile("LEDGER")).contents);
      const proof = await Proof.attempt(async (job) => {
        if (++runs === 4) await rm(join(folder, "LEDGER.DAT"));
        return runJob(folder, job);
      }, { ...DEFAULT_CONFIG, command: "LEDGER.COM" }, [], LEDGER_PLAN);
      expect(proof.rounds[0]!.failed).toBeNull();
      expect(proof.passed).toBe(false);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }, 40_000);
});
