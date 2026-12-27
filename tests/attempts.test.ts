import { expect, test } from "bun:test";
import type { Attempt } from "../src/repair/loop";
import { captionFor, momentsFor, playedAt, positionOf, secondsToPlay } from "../src/web/attempts";

const attempt = (number: number, verdict: Attempt["verdict"], kept: boolean, change: Attempt["change"] = null) =>
  ({ number, verdict, kept, change, decidedBy: change ? "known-fix" : "start", evidence: { screens: [{ after: "start-up" }, { after: "f1" }] } }) as unknown as Attempt;
const FIRST = attempt(1, "dead", true);
const UNDONE = attempt(2, "dead", false, { kind: "set", field: "cycles", value: 6_000 });
const WORKS = attempt(3, "remembers", true, { kind: "set", field: "cycles", value: 3_000 });
const shows = (each: Attempt) => momentsFor(each, 0).map(({ show }) => show);

test("only an attempt that was rolled back is rewound, also when the program came up", () => {
  expect(shows(FIRST)).toEqual(["last"]);
  expect(shows(UNDONE)).toEqual(["last", "rewind"]);
  expect(shows(WORKS)).toEqual(["nothing", "first", "last"]);
  expect(shows(attempt(4, "responds", false))).toEqual(["nothing", "first", "last", "rewind"]);
});

test("each rollback is quicker than the one before, and the first working screen is held for two seconds", () => {
  const rewinds = [0, 1, 2].map((failures) => momentsFor(UNDONE, failures).at(-1)!.ms);
  expect(rewinds).toEqual(rewinds.toSorted((a, b) => b - a));
  expect(new Set(rewinds).size).toBe(3);
  expect(momentsFor(WORKS, 2)[1]).toMatchObject({ show: "first", ms: 2_000 });
});

test("stepping to an attempt lands on its result, never on the empty pause before it", () => {
  expect([FIRST, UNDONE, WORKS].map((each) => shows(each)[playedAt(each)])).toEqual(["last", "last", "last"]);
});

test("the total is told only once the repair has ended", () => {
  expect(positionOf(UNDONE, 3)).toBe("Attempt 2 of 3");
  expect(positionOf(UNDONE, null)).toBe("Attempt 2");
});

test("the words under the screen say what was tried and what can be seen", () => {
  expect(captionFor(UNDONE, "last")).toBe("Set the speed to 6,000 cycles. This is the last thing on the screen.");
  expect(captionFor(UNDONE, "rewind")).toBe("Rolling back. The computer is put back as it was before this attempt.");
  expect(captionFor(WORKS, "nothing")).toBe("Set the speed to 3,000 cycles.");
  expect(captionFor(WORKS, "first")).toBe("Set the speed to 3,000 cycles. This is its first screen.");
  expect(captionFor(WORKS, "last")).toBe("Set the speed to 3,000 cycles. Then Attic pressed f1.");
  expect(captionFor(FIRST, "last")).toStartWith("Started it as it is.");
  const empty = { ...FIRST, evidence: { screens: [{ after: "start-up", text: " \n " }] } } as unknown as Attempt;
  expect(captionFor(empty, "last")).toBe("Started it as it is. The screen stayed empty.");
});

test("the length of the recording is the sum of what is shown", () => {
  expect(secondsToPlay([WORKS])).toBe(4);
  expect(secondsToPlay([FIRST, UNDONE, WORKS])).toBe(7);
});
