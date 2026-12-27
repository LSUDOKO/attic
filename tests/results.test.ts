import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Evaluation } from "../corpus/evaluate";
import { tally } from "../src/web/pages/Results";
import { type Site, startSite } from "./site";

const docs = new URL("../docs/", import.meta.url);
const evaluation = (await Bun.file(new URL("evaluation.json", docs)).json()) as Evaluation;
const report = await Bun.file(new URL("EVALUATION.md", docs)).text();

let site: Site;
beforeAll(async () => (site = await startSite()));
afterAll(() => site.close());

test("anyone may read the measured results, exactly as they were written down", async () => {
  const response = await site.get("/api/results");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(evaluation);
});

test("the page counts the same as the written report", () => {
  const { counts, goal } = tally(evaluation.rows);
  for (const [verdict, ...numbers] of counts) expect(report).toContain(`| \`${verdict}\` | ${numbers.map((number) => number ?? "not run").join(" | ")} |`);
  expect(report).toContain(`| **Got as far as it could** | ${goal.map((number) => number ?? "not run").join(" | ")} |`);
  expect(counts).toHaveLength(4);
});

test("a run without a model is not counted as zero", () => {
  const rows = evaluation.rows.map((row) => ({ ...row, agent: null }));
  expect(tally(rows).goal[2]).toBeNull();
  expect(tally(rows.map((row) => ({ ...row, agent: row.fixes }))).goal[2]).toBe(tally(rows).goal[1]);
});
