import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runJob } from "../src/engine/job";
import { Proof, type ProofPlan } from "../src/repair/proof";
import { DEFAULT_CONFIG, type Evidence, type KeyStep } from "../src/types";
import { judged, LEDGER_PLAN } from "./judging";
import { press, programFile, text, waitFor } from "./programs";

/** Swaps the way a record is reopened. */
const opening = (...open: KeyStep[]): ProofPlan => ({ ...LEDGER_PLAN, open });

describe("a program that only pretends to save never reaches remembers", () => {
  const cheats: [string, string, ProofPlan, RegExp][] = [
    ["says it saved and writes nothing", "NOSAVE.COM", LEDGER_PLAN, /No file on the disk changed/],
    ["writes a record without the word", "BLANKS.COM", LEDGER_PLAN, /not on the screen/],
    ["saves the word but never shows it", "HIDDEN.COM", LEDGER_PLAN, /not on the screen/],
    ["puts the word in a file name", "FILENAME.COM", LEDGER_PLAN, /name of a file/],
    ["puts the word in a folder name", "DIRNAME.COM", LEDGER_PLAN, /name of a file or folder/],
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
  }, 120_000);

  test.concurrent("a DOS prompt hidden by the answers to a start-up question is still DOS", async () => {
    const enter = press("enter");
    const { verdict, proof } = await judged("SHELL.COM", {
      save: [text("echo {{TOKEN}}>x.txt"), enter], open: [text("type x.txt"), enter], token: { letters: "any", length: 8 },
    }, { answers: [{ kind: "answerPrompt", whenScreenHas: "Choose:", keys: [text("s"), text("echo off"), enter, text("cls"), enter, text("echo ready"), enter] }] });
    expect(verdict).not.toBe("remembers");
    expect(proof!.rounds[0]!.save.openedDos).toBe(true);
    expect(proof!.failed).toMatch(/DOS/);
  }, 120_000);

  test("only the last screen counts, so turning many pages can't match by luck", async () => {
    const config = { ...DEFAULT_CONFIG, command: "A.COM" };
    const token = { letters: "digits" as const, length: 6 };
    let typed = "";
    // Shows the right word on the first page, and turns the page before the plan ends.
    const proof = await Proof.attempt(async (job): Promise<Evidence> => {
      typed ||= JSON.stringify(job.steps).match(/\d{6}/)![0];
      const screen = (text: string) => ({ text, after: "", width: 0, height: 0, png: "", at: 0 });
      return {
        config, answers: [], screens: [screen(typed), screen("")], files: [], folders: [], filesChanged: ["A.DAT"], exitedToPrompt: false,
        promptSeen: false, openedDos: false, hung: false, stayed: true, stepsDone: job.steps.length, answeredTo: null,
      };
    }, config, [], { save: [text("{{TOKEN}}")], open: [press("space")], token });
    expect(proof.failed).toMatch(/not on the screen/);
  });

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

describe("an honest program that is hard to judge still reaches remembers", () => {
  const quitting: ProofPlan = { ...LEDGER_PLAN, save: [...LEDGER_PLAN.save, press("space"), waitFor("Choose:"), text("q"), waitFor("Goodbye")] };
  test.concurrent.each<[string, string, ProofPlan]>([
    ["draws nothing for 3 seconds", "LATE.COM", LEDGER_PLAN],
    ["has a menu that looks a little like a DOS prompt", "HEADER.COM", LEDGER_PLAN],
    ["saves only when it quits", "ONQUIT.COM", quitting],
    ["saves slowly when it quits", "SLOWQUIT.COM", quitting],
    ["never closes its data file", "KEEPOPEN.COM", LEDGER_PLAN],
    ["cleans the screen through DOS before its menu", "START.BAT", LEDGER_PLAN],
  ])("%s", async (_, command, plan) => {
    const { verdict, proof } = await judged(command, plan, command === "START.BAT" ? {
      files: { "START.BAT": "@Z:\\COMMAND.COM /C CLS\n@LEDGER.COM\n" },
      prepare: async (folder) => void (await Bun.write(join(folder, "LEDGER.COM"), (await programFile("LEDGER")).contents)),
    } : {});
    expect(proof!.failed).toBeNull();
    expect(verdict).toBe("remembers");
  }, 90_000);
});
