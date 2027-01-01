import { describe, expect, test } from "bun:test";
import { combined } from "../src/engine/screen";
import { judged, LEDGER_PLAN } from "./judging";
import { startProgram } from "./programs";

/** Screens that the first evaluation showed we judged wrongly. */
describe("a clock on the screen", () => {
  test.concurrent("doesn't hide that a program answers a key", async () => {
    const { verdict, evidence } = await judged("CLOCK.COM", null);
    expect(evidence.screens[0]!.text).toMatch(/\d{4}$/m);
    expect(verdict).toBe("responds");
  }, 120_000);

  test.concurrent("isn't taken for an answer", async () => {
    const { verdict, evidence } = await judged("ASLEEP.COM", null);
    expect(evidence.answeredTo).toBeNull();
    expect(verdict).toBe("starts");
  }, 120_000);
});

test.concurrent("a program that draws a DOS prompt of its own isn't dead, and can still be proved", async () => {
  const { verdict, evidence } = await judged("PANEL.COM", LEDGER_PLAN);
  expect(evidence.promptSeen).toBe(false);
  expect(verdict).toBe("remembers");
}, 120_000);

test.concurrent("a letter under a block cursor is still read", async () => {
  const { verdict } = await judged("CURSOR.COM", LEDGER_PLAN);
  expect(verdict).toBe("remembers");
}, 120_000);

test("two looks are only combined when nothing else changed", () => {
  expect(combined("\ufffdATEL", "PATEL")).toBe("PATEL");
  expect(combined("PATE\ufffd", "\ufffdATEL")).toBe("PATEL");
  expect(combined("\ufffdATEL", "PATEN")).toBeNull();
  expect(combined("PATEL", "PATEL 2")).toBeNull();
  expect(combined("PATEL", " ATEL")).toBeNull();
  expect(combined("PATEL\n1", " ATEL\n1", 1)).toBe("PATEL\n1");
  expect(combined("PATEL\n1", "PATE\n1", 1)).toBe("PATEL\n1");
  expect(combined("PATEL", "  TEL", 1)).toBeNull();
  expect(combined("PATEL", "PATER", 1)).toBeNull();
});

test.concurrent("the memory helper is lent from outside the family's disk", async () => {
  const files = { "HELP.BAT": "@echo off\ncwsdpmi -p\n" };
  const [without, lent] = await Promise.all([judged("HELP.BAT", null, { files }), judged("HELP.BAT", null, { files, config: { dpmi: true } })]);
  expect(without.evidence.screens.at(-1)!.text).not.toContain("CWSDPMI V");
  expect(lent.evidence.screens.at(-1)!.text).toContain("CWSDPMI V");
  expect(lent.evidence.files).toEqual(["HELP.BAT"]);
}, 120_000);

test.concurrent("a real prompt below everything else is still a prompt", async () => {
  const machine = await startProgram("SHELL");
  try {
    await machine.launch([]);
    expect(machine.promptSeen).toBe(false);
    await machine.press({ type: "text", text: "s" });
    await machine.settle();
    expect(machine.promptSeen).toBe(true);
  } finally {
    await machine.stop();
  }
}, 120_000);
