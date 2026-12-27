import { describe, expect, test } from "bun:test";
import type { Machine } from "../src/engine/machine";
import type { Answer, KeyStep } from "../src/types";
import { press, startProgram, text, waitFor } from "./programs";

const MENU = "SHOP LEDGER";
const newRecord = (name: string): KeyStep[] => [text("1"), waitFor("Customer name:"), text(name), press("enter"), waitFor("Record saved")];
const list = [text("2"), waitFor("Records on file:"), waitFor("Press a key.")];

async function using<T>(starting: Promise<Machine>, use: (machine: Machine) => Promise<T>): Promise<T> {
  const machine = await starting;
  try {
    return await use(machine);
  } finally {
    await machine.stop();
  }
}
const steps = async (machine: Machine, list: KeyStep[]) => {
  for (const step of list) expect(await machine.press(step)).toBe(true);
};
/** What a person sees once the program has settled. */
const opening = (starting: Promise<Machine>, answers: Answer[] = []) =>
  using(starting, async (machine) => ({ ...(await machine.launch(answers)), text: (await machine.text()) ?? "" }));

describe("each program fails as designed, and recovers with the right change", () => {
  test("TOOFAST overflows a division on a fast CPU", async () => {
    const [fast, slow] = await Promise.all([opening(startProgram("TOOFAST")), opening(startProgram("TOOFAST", { cycles: 3_000 }))]);
    expect(fast).toMatchObject({ phase: "ended", text: expect.stringContaining("Runtime error 200") });
    expect(slow).toMatchObject({ phase: "running", text: expect.stringContaining(MENU) });
  }, 30_000);

  test("FOLDER needs C:\\SHOP\\DATA", async () => {
    const [without, withIt] = await Promise.all([opening(startProgram("FOLDER")), opening(startProgram("FOLDER", { folders: ["SHOP", "SHOP/DATA"] }))]);
    expect(without).toMatchObject({ phase: "ended", text: expect.stringContaining("Path not found: C:\\SHOP\\DATA") });
    expect(withIt.text).toContain(MENU);
  }, 30_000);

  test("EMS needs expanded memory", async () => {
    const [off, on] = await Promise.all([opening(startProgram("EMS", { ems: false })), opening(startProgram("EMS", { ems: true }))]);
    expect(off).toMatchObject({ phase: "ended", text: expect.stringContaining("needs expanded memory") });
    expect(on.text).toContain(MENU);
  }, 30_000);

  test("LOWMEM needs loadfix", async () => {
    const [low, high] = await Promise.all([opening(startProgram("LOWMEM")), opening(startProgram("LOWMEM", { loadfix: true }))]);
    expect(low).toMatchObject({ phase: "ended", text: expect.stringContaining("Packed file is corrupt") });
    expect(high.text).toContain(MENU);
  }, 30_000);

  test("ASK stays at its question until it is answered", async () => {
    const answer: Answer = { kind: "answerPrompt", whenScreenHas: "colour monitor (Y/N)?", keys: [text("y")] };
    const [stuck, answered] = await Promise.all([opening(startProgram("ASK")), opening(startProgram("ASK"), [answer])]);
    expect(stuck.text).toContain("colour monitor");
    expect(stuck.text).not.toContain(MENU);
    expect(answered.text).toContain(MENU);
  }, 30_000);

  test("FREEZE never draws anything", async () => {
    expect(await opening(startProgram("FREEZE"))).toMatchObject({ phase: "running", text: expect.stringMatching(/^\s*$/) });
  }, 30_000);
});

/** Adds a record, then opens the list on a new computer that has only the files the first one left. */
async function acrossRestart(program: Parameters<typeof startProgram>[0]) {
  const disk = await using(startProgram(program), async (machine) => {
    await steps(machine, [waitFor(MENU), ...newRecord("MRS PATEL")]);
    return (await machine.changes("start")).files;
  });
  const again = await using(startProgram(program, { disk }), async (machine) => {
    await steps(machine, [waitFor(MENU), ...list]);
    return (await machine.text())!;
  });
  return { files: disk.map((file) => file.path), again };
}

describe("saving", () => {
  test.concurrent("LEDGER keeps a record across a restart", async () => {
    const { files, again } = await acrossRestart("LEDGER");
    expect(files).toEqual(["LEDGER.DAT"]);
    expect(again).toContain("MRS PATEL");
  }, 30_000);

  test.concurrent("NOSAVE says it saved, shows the record, and loses it", async () => {
    const shown = await using(startProgram("NOSAVE"), async (machine) => {
      await steps(machine, [waitFor(MENU), ...newRecord("MRS PATEL"), press("enter"), waitFor(MENU), ...list]);
      return (await machine.text())!;
    });
    expect(shown).toContain("MRS PATEL");
    const { files, again } = await acrossRestart("NOSAVE");
    expect(files).toEqual([]);
    expect(again).not.toContain("PATEL");
  }, 30_000);

  test.concurrent("BLANKS changes the disk but loses the text", async () => {
    const { files, again } = await acrossRestart("BLANKS");
    expect(files).toEqual(["LEDGER.DAT"]);
    expect(again).not.toContain("PATEL");
  }, 30_000);

  test.concurrent("HIDDEN saves the text but never shows it", async () => {
    const { files, again } = await acrossRestart("HIDDEN");
    expect(files).toEqual(["LEDGER.DAT"]);
    expect(again).not.toContain("PATEL");
  }, 30_000);

  test.concurrent("SHELL gives a real DOS prompt", async () => {
    await using(startProgram("SHELL"), async (machine) => {
      await steps(machine, [waitFor(MENU), text("s"), waitFor("C:\\>"), text("echo hello> X.TXT"), press("enter")]);
      await machine.settle();
      expect((await machine.changes("start")).files.map((file) => file.path)).toEqual(["X.TXT"]);
    });
  }, 30_000);

  test.concurrent("QUITS goes back to DOS after saving", async () => {
    await using(startProgram("QUITS"), async (machine) => {
      await steps(machine, [waitFor(MENU), ...newRecord("MRS PATEL"), press("enter"), waitFor("Goodbye")]);
      expect((await machine.settle()).phase).toBe("ended");
    });
  }, 30_000);
});

test("FILENAME keeps the text only as a file name", async () => {
  const { files, again } = await using(startProgram("FILENAME"), async (machine) => {
    await steps(machine, [waitFor(MENU), ...newRecord("PATEL"), press("enter"), waitFor(MENU), ...list]);
    return { files: (await machine.changes("start")).files.map((file) => file.path), again: (await machine.text())! };
  });
  expect(files).toEqual(["PATEL.RE"]);
  expect(again).toContain("PATEL.RE");
}, 30_000);
