import { describe, expect, test } from "bun:test";
import { guesses, knownFixes } from "../src/repair/fixes";
import type { Attempt } from "../src/repair/loop";
import { RepairStore } from "../src/repair/store";
import { type Change, DEFAULT_CONFIG, type Evidence, type MachineConfig } from "../src/types";
import { LEDGER_PLAN } from "./judging";
import { repaired } from "./repairing";

const plan = LEDGER_PLAN;
const changes = (attempts: Attempt[]) => attempts.map((attempt) => attempt.change);

describe("known fixes repair the test programs and prove it", () => {
  test.concurrent("LEDGER needs nothing", async () => {
    const { verdict, attempts, disk } = await repaired("LEDGER", { plan });
    expect(verdict).toBe("remembers");
    expect(attempts).toHaveLength(1);
    // The words typed as proof are not left in the family's data.
    expect(disk.files.map((file) => file.path)).toEqual(["LEDGER.COM"]);
  }, 120_000);

  test.concurrent("TOOFAST is slowed down until it runs", async () => {
    const { verdict, attempts, setup } = await repaired("TOOFAST", { plan });
    expect(attempts.map((a) => [a.verdict, a.kept, a.decidedBy])).toEqual([["dead", true, "start"], ["dead", false, "known-fix"], ["remembers", true, "known-fix"]]);
    expect(verdict).toBe("remembers");
    expect(setup.config.cycles).toBe(3_000);
  }, 120_000);

  test.concurrent("FOLDER gets its folder", async () => {
    const { verdict, setup, disk } = await repaired("FOLDER", { plan });
    expect(setup.changes).toEqual([{ kind: "makeFolder", path: "SHOP/DATA" }]);
    expect(verdict).toBe("remembers");
    expect(disk.folders).toEqual(["SHOP", "SHOP/DATA"]);
    expect(disk.files.map((file) => file.path)).toEqual(["FOLDER.COM"]);
  }, 120_000);

  test.concurrent("EMS gets expanded memory", async () => {
    const { verdict, setup } = await repaired("EMS", { plan, config: { ems: false } });
    expect(setup.config.ems).toBe(true);
    expect(verdict).toBe("remembers");
  }, 120_000);

  test.concurrent("LOWMEM is loaded higher", async () => {
    const { verdict, setup } = await repaired("LOWMEM", { plan });
    expect(setup.config.loadfix).toBe(true);
    expect(verdict).toBe("remembers");
  }, 120_000);

  test.concurrent("ASK has its question answered", async () => {
    const { verdict, setup } = await repaired("ASK", { plan });
    expect(setup.changes).toEqual([{ kind: "answerPrompt", whenScreenHas: "Do you have a colour monitor (Y/N)?", keys: [{ type: "key", key: "y" }] }]);
    expect(verdict).toBe("remembers");
  }, 120_000);
});

describe("it stops, and says why", () => {
  test.concurrent("a program that can't be helped never sees the same machine twice", async () => {
    const { verdict, attempts, stopped } = await repaired("FREEZE", { plan });
    expect(verdict).toBe("dead");
    expect(stopped).toBe("nothing left to try");
    expect(attempts.length).toBeGreaterThan(3);
    expect(new Set(changes(attempts).map((change) => JSON.stringify(change))).size).toBe(attempts.length);
    expect(attempts.slice(1).every((attempt) => !attempt.kept && attempt.decidedBy === "guess")).toBe(true);
  }, 120_000);

  test.concurrent("the attempt limit holds, and a repeated idea is not tried again", async () => {
    let asked = 0;
    const same: Change = { kind: "set", field: "memoryMb", value: 8 };
    const { attempts, stopped } = await repaired("FREEZE", {
      limits: { attempts: 3, minutes: 5 },
      advisor: async () => (asked++, { reason: "Try less memory.", change: same }),
    });
    expect(stopped).toBe("attempt limit");
    expect(attempts).toHaveLength(3);
    expect(changes(attempts).filter((change) => Bun.deepEquals(change, same))).toHaveLength(1);
    expect(asked).toBe(3);
  }, 120_000);

  test.concurrent("the time limit cuts off a run that is still going", async () => {
    const began = performance.now();
    const { stopped } = await repaired("TOOFAST", { plan, limits: { attempts: 12, minutes: 0.1 } });
    expect(stopped).toBe("time limit");
    expect(performance.now() - began).toBeLessThan(9_000);
  }, 120_000);

  test.concurrent("a pretender ends honestly below remembers", async () => {
    const { verdict, attempts } = await repaired("NOSAVE", { plan });
    expect(verdict).toBe("responds");
    expect(attempts[0]!.proof!.failed).toBe("No file on the disk changed.");
  }, 120_000);

  test.concurrent("without a way to check saving, responds is the most it claims", async () => {
    expect(await repaired("LEDGER")).toMatchObject({ verdict: "responds", stopped: "no way to check saving" });
    expect(await repaired("LEDGER", { savesNothing: true })).toMatchObject({ verdict: "responds", stopped: "nothing to save", lastWord: null });
  }, 120_000);

  test.concurrent("the owner can stop it", async () => {
    const stop = new AbortController();
    const { stopped, attempts } = await repaired("FREEZE", { signal: stop.signal, onAttempt: () => stop.abort() });
    expect(stopped).toBe("stopped by the owner");
    expect(attempts).toHaveLength(1);
  }, 120_000);
});

describe("what the table knows", () => {
  const seen = (text: string, more: Partial<Evidence> = {}, config: Partial<MachineConfig> = {}) => ({
    config: { ...DEFAULT_CONFIG, command: "SHOP/SHOP.EXE", ...config },
    programs: ["SHOP/SHOP.EXE"],
    evidence: {
      config: { ...DEFAULT_CONFIG, command: "SHOP/SHOP.EXE", ...config }, answers: [], folders: [],
      screens: [{ text, width: 640, height: 400, png: "", at: 0, after: "start-up" }], files: [], filesChanged: [], exitedToPrompt: true,
      promptSeen: false, openedDos: false, hung: false, stayed: false, stepsDone: 0, answeredTo: null, ...more,
    },
  });
  test.each<[string, Partial<Evidence>, Partial<MachineConfig>, Change]>([
    ["Path not found: C:\\SHOP\\DATA", {}, {}, { kind: "makeFolder", path: "SHOP/DATA" }],
    ["C:\\BILLS does not exist", {}, {}, { kind: "makeFolder", path: "BILLS" }],
    ["Cannot open CUSTOMER.DBF", { files: ["DATA/CUSTOMER.DBF"] }, {}, { kind: "set", field: "workDir", value: "DATA" }],
    ["This program requires a VGA display", {}, { machine: "cga" }, { kind: "set", field: "machine", value: "vgaonly" }],
    ["Not enough memory to run", {}, { loadfix: true }, { kind: "set", field: "loadfix", value: false }],
    ["Divide overflow", {}, {}, { kind: "set", field: "cycles", value: 6_000 }],
    ["Please type SET SHOP=C:\\SHOP first", {}, {}, { kind: "set", field: "env", value: { SHOP: "C:\\SHOP" } }],
    ["Load error: no DPMI - Get csdpmi*b.zip", {}, {}, { kind: "set", field: "dpmi", value: true }],
    ["No HIMEM found", {}, { xms: false }, { kind: "set", field: "xms", value: true }],
  ])("%s", (text, evidence, config, change) => {
    expect(knownFixes(seen(text, evidence, config))[0]?.change).toEqual(change);
  });

  test("an ordinary screen gives it no ideas", () => {
    expect(knownFixes(seen("SHOP LEDGER\n1 New record\n2 List", { exitedToPrompt: false, stayed: true }))).toEqual([]);
    expect(guesses(seen("SHOP LEDGER", { exitedToPrompt: false, stayed: true }))).toEqual([]);
  });

  test("every guess says it is one", () => {
    expect(guesses(seen("")).every((fix) => fix.reason.includes("Guess:"))).toBe(true);
  });
});

test("the attempt log survives a restart, and notices what was interrupted", async () => {
  const path = `${process.env.TMPDIR ?? "/tmp"}/attic-store-${crypto.randomUUID()}.sqlite`;
  const attempt = { number: 1, reason: "Start it as it is.", verdict: "dead", kept: true } as Attempt;
  const first = new RepairStore(path);
  first.start({ id: "a", title: "Shop", story: "[story]", isPublic: false });
  first.addAttempt("a", attempt);
  expect(() => first.addAttempt("a", attempt)).toThrow();
  first.start({ id: "b", title: "Done", story: "", isPublic: true });
  first.finish("b", { verdict: "responds", stopped: "nothing to save", lastWord: null, setup: { config: { ...DEFAULT_CONFIG, command: "A.EXE" }, changes: [] } });
  first.close();
  const again = new RepairStore(path);
  expect(again.get("a")).toMatchObject({ stopped: "interrupted", verdict: null });
  expect(again.attempts("a")).toEqual([attempt]);
  expect(again.get("b")).toMatchObject({ verdict: "responds", stopped: "nothing to save", isPublic: true, setup: { config: { command: "A.EXE" } } });
  expect(again.list().map((row) => row.id).toSorted()).toEqual(["a", "b"]);
  again.close();
  for (const end of ["", "-wal", "-shm"]) await Bun.file(path + end).delete().catch(() => {});
});
