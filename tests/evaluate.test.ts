import { expect, test } from "bun:test";
import { type Evaluation, report, type Result } from "../corpus/evaluate";

test("the report names every failure, and says when no model ran", () => {
  const result = (verdict: Result["verdict"], why = ""): Result => ({ verdict, attempts: 1, seconds: 2, stopped: "nothing left to try", changes: 0, why });
  const evaluation: Evaluation = {
    ranAt: "2026-12-27T00:00:00Z", engine: "test", computer: "test", model: null,
    rows: [
      { id: "a", title: "Good", kind: "editor", goal: "remembers", defaults: result("dead"), fixes: result("remembers"), agent: null },
      { id: "b", title: "Bad", kind: "game", goal: "responds", defaults: result("dead"), fixes: result("dead", "Needs | a mouse"), agent: null },
    ],
  };
  const text = report(evaluation);
  expect(text).toContain("| `remembers` | 0 | 1 | not run |");
  expect(text).toContain("| **Got as far as it could** | 0 | 1 | not run |");
  expect(text).toContain("| Bad | dead | nothing left to try | Needs \\| a mouse | - |");
  expect(text.split("Where it fell short")[1]).not.toContain("Good");
});
