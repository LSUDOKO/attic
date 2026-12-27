import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyToDisk, readDisk, writeChanges } from "../src/engine/disk";
import { judge } from "../src/repair/judge";
import { Proof, ProofPlan } from "../src/repair/proof";
import { DEFAULT_CONFIG, type Evidence } from "../src/types";
import { judged, LEDGER_PLAN } from "./judging";
import { text, waitFor } from "./programs";

describe("the four verdicts", () => {
  test.concurrent("dead: it fell back to DOS", async () => {
    expect((await judged("TOOFAST.COM", null)).verdict).toBe("dead");
  }, 30_000);

  test.concurrent("dead: it froze before drawing anything", async () => {
    const { verdict, evidence } = await judged("FREEZE.COM", null);
    expect(evidence.hung).toBe(true);
    expect(verdict).toBe("dead");
  }, 30_000);

  test.concurrent("starts: its screen stayed but no key did anything", async () => {
    const { verdict } = await judged("STUCK.BAT", null, {
      files: { "STUCK.BAT": "@echo Working...\n@HANG.COM\n" },
      // cli / jmp $
      prepare: async (folder) => void (await Bun.write(join(folder, "HANG.COM"), new Uint8Array([0xfa, 0xeb, 0xfe]))),
    });
    expect(verdict).toBe("starts");
  }, 30_000);

  test.concurrent("starts, at most: an error message that waits for a key and then quits", async () => {
    const { verdict } = await judged("ERR.BAT", null, { files: { "ERR.BAT": "@echo Cannot find DATA\n@pause\n" } });
    expect(verdict).toBe("starts");
  }, 30_000);

  test.concurrent("responds: a key changed the screen", async () => {
    expect((await judged("LEDGER.COM", null)).verdict).toBe("responds");
  }, 30_000);

  test.concurrent("remembers: a random word came back after a restart, twice", async () => {
    const { verdict, proof } = await judged("LEDGER.COM", LEDGER_PLAN);
    expect(proof!.failed).toBeNull();
    expect(verdict).toBe("remembers");
    expect(proof!.rounds).toHaveLength(2);
    expect(proof!.rounds[0]!.token).not.toBe(proof!.rounds[1]!.token);
  }, 40_000);

  test.concurrent("remembers: quitting after an honest save is fine", async () => {
    expect((await judged("QUITS.COM", LEDGER_PLAN)).verdict).toBe("remembers");
  }, 40_000);
});

describe("nothing but a real proof counts", () => {
  const alive: Evidence = {
    config: { ...DEFAULT_CONFIG, command: "SHOP.EXE" }, answers: [], screens: [], files: [], folders: [], filesChanged: [], exitedToPrompt: false, promptSeen: false, openedDos: false, hung: false, stayed: true, stepsDone: 0, answeredTo: "enter",
  };
  test("an object that looks like a passed proof is ignored", () => {
    const forged = { passed: true, answered: true, rounds: [], failed: null } as unknown as Proof;
    expect(judge(alive, forged)).toBe("responds");
    expect(judge(alive, JSON.parse(JSON.stringify(forged)))).toBe("responds");
  });

  test("a proof for one machine doesn't count for another", async () => {
    const config = alive.config;
    let word = "";
    const proof = await Proof.attempt(async ({ steps }) => {
      const typed = steps.find((step) => step.type === "text");
      if (typed) word = typed.text;
      return { ...alive, filesChanged: ["A.DAT"], stepsDone: steps.length, screens: [{ text: word, width: 0, height: 0, png: "", at: 0, after: "" }] };
    }, config, [], { save: [text("{{TOKEN}}")], open: [], token: { letters: "any", length: 8 } });
    expect(judge(alive, proof)).toBe("remembers");
    expect(judge({ ...alive, config: { ...config, command: "EDIT.COM" } }, proof)).toBe("responds");
    expect(judge({ ...alive, answers: [{ kind: "answerPrompt", whenScreenHas: "Year?", keys: [text("1")] }] }, proof)).toBe("responds");
  });

  test.each([
    ["the word in the keys that reopen the record", { ...LEDGER_PLAN, open: [text("{{TOKEN}}")] }],
    ["the word in a wait", { ...LEDGER_PLAN, open: [waitFor("{{TOKEN}}")] }],
    ["a disguised word", { ...LEDGER_PLAN, open: [text("{{token}}")] }],
    ["no word at all", { ...LEDGER_PLAN, save: [text("hello")] }],
    ["a word too short to be random", { ...LEDGER_PLAN, token: { letters: "digits", length: 3 } }],
  ])("a plan with %s is refused", (_, plan) => {
    expect(ProofPlan.safeParse(plan).success).toBe(false);
  });
});

test("a folder can take the place of a file, and nothing else is lost", async () => {
  const folder = await mkdtemp(join(tmpdir(), "attic-swap-"));
  try {
    await Bun.write(join(folder, "DATA"), "old");
    const contents = new Uint8Array([1]);
    await writeChanges(folder, { files: [{ path: "DATA/A.DAT", contents }, { path: "NEW.DAT", contents }], folders: ["DATA"], deleted: ["DATA"] });
    expect((await readDisk(folder)).files.map((file) => file.path)).toEqual(["DATA/A.DAT", "NEW.DAT"]);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("disk changes can't leave the disk", async () => {
  const folder = await mkdtemp(join(tmpdir(), "attic-disk-"));
  try {
    await Bun.write(join(folder, "A.TXT"), "a");
    await applyToDisk(folder, { kind: "copyFile", from: "A.TXT", to: "SUB/B.TXT" });
    await applyToDisk(folder, { kind: "makeFolder", path: "SHOP/DATA" });
    const disk = await readDisk(folder);
    expect(disk.files.map((file) => file.path)).toEqual(["A.TXT", "SUB/B.TXT"]);
    expect(disk.folders).toEqual(["SHOP", "SHOP/DATA", "SUB"]);
    expect(applyToDisk(folder, { kind: "makeFolder", path: "../X" })).rejects.toThrow("outside the disk");
    expect(applyToDisk(folder, { kind: "copyFile", from: "NO.TXT", to: "B.TXT" })).rejects.toThrow("no NO.TXT");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
