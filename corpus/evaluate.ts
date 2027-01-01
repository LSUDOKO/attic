import { appendFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { intake } from "../src/intake";
import { type Attempt, repair, type RepairOptions } from "../src/repair/loop";
import { modelAdvisor, modelFromEnv } from "../src/repair/model";
import { firstConfig, type Verdict, VERDICTS } from "../src/types";
import { localWorkshop } from "../src/workshop/local";
import { filesIn } from "./download";
import { FILES, PROGRAMS, type Program } from "./index";

/** Runs every program with ordinary settings, with known fixes only, and with the full agent. Writes every result, good or bad. */
export type Result = { verdict: Verdict; attempts: number; seconds: number; stopped: string; changes: number; why: string; /** Why the model had nothing more to suggest. */ lastWord?: string };
export type Row = { id: string; title: string; kind: string; goal: Verdict; defaults: Result; fixes: Result; agent: Result | null; modelFailures?: number };
export type Evaluation = {
  ranAt: string; engine: string; computer: string; model: string | null; rows: Row[];
  /** Questions to the model that got no usable answer. They would look as if the model had no idea. */
  modelFailures?: number;
};

const LIMITS = { attempts: 12, minutes: 5 };
const goalOf = (program: Program): Verdict => (program.savesNothing ? "responds" : "remembers");

function resultOf(attempts: Attempt[], stopped: string, lastWord: string | null = null): Result {
  const best = attempts.findLast((attempt) => attempt.kept)!;
  const words = (best.evidence.screens.at(-1)?.text ?? "").split("\n").map((line) => line.replace(/[^ -~]+/g, " ").trim()).filter((line) => /[a-z]{2}/i.test(line));
  const why = best.verdict === "remembers" ? "" : best.proof?.failed ?? (best.evidence.hung ? "The screen stayed empty, or it stopped answering." : words.at(-1)?.slice(0, 100) ?? "");
  return { verdict: best.verdict, attempts: attempts.length, seconds: Math.round(attempts.reduce((sum, attempt) => sum + attempt.tookMs, 0) / 1000), stopped, changes: attempts.filter((attempt) => attempt.kept && attempt.change).length, why, ...(lastWord && { lastWord }) };
}

async function measure(program: Program, model: ReturnType<typeof modelFromEnv>): Promise<Row> {
  let modelFailures = 0;
  const onProblem = (problem: string) => console.log(`${program.id}, model failure ${++modelFailures}: ${problem}`);
  const disk = intake(await filesIn(join(FILES, program.id)));
  const command = program.program.toUpperCase();
  const root = await mkdtemp(join(tmpdir(), "attic-measure-"));
  const run = async (advisor?: RepairOptions["advisor"]) => {
    const workshop = localWorkshop(root);
    await workshop.load(disk.files);
    return repair({
      workshop, config: firstConfig(command), files: disk.files.map(({ path }) => path), programs: disk.programs.filter(({ kind }) => kind === "dos").map(({ path }) => path),
      plan: program.plan, savesNothing: program.savesNothing, limits: LIMITS, advisor,
    });
  };
  try {
    const known = await run();
    const first = known.attempts.slice(0, 1);
    const full = model && (await run(modelAdvisor({ ...model, story: "", onProblem })));
    return {
      id: program.id, title: program.title, kind: program.kind, goal: goalOf(program),
      // The first attempt is always the program with ordinary settings, so it isn't run a second time.
      defaults: resultOf(first, "one attempt"), fixes: resultOf(known.attempts, known.stopped), agent: full && resultOf(full.attempts, full.stopped, full.lastWord), ...(modelFailures && { modelFailures }),
    };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

export function report({ ranAt, engine, computer, model, modelFailures, rows }: Evaluation): string {
  const columns: [string, (row: Row) => Result | null][] = [["Ordinary settings", (row) => row.defaults], ["Known fixes only", (row) => row.fixes], ["Full agent", (row) => row.agent]];
  const count = (pick: (row: Row) => Result | null, test: (result: Result, row: Row) => boolean) => (rows.some(pick) ? `${rows.filter((row) => pick(row) && test(pick(row)!, row)).length}` : "not run");
  const short = (rows: Row[], pick: (row: Row) => Result | null) => rows.filter((row) => (pick(row) ?? row.fixes).verdict !== row.goal);
  const missed = short(rows, (row) => row.agent);
  const cell = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ") || "-";
  return `# Evaluation

Written by \`bun corpus/evaluate.ts\` on ${ranAt.slice(0, 10)}. Don't edit it by hand. How the programs were chosen: [corpus/README.md](../corpus/README.md).

- **Programs:** ${rows.length}
- **Computer:** ${computer}, ${engine}
- **Model:** ${model ?? "not run. There was no model to use"}${modelFailures ? `. ${modelFailures} questions got no usable answer` : ""}
- **Limits for each program:** ${LIMITS.attempts} attempts or ${LIMITS.minutes} minutes

| | ${columns.map(([name]) => name).join(" | ")} |
|---|${columns.map(() => "---|").join("")}
${VERDICTS.toReversed().map((verdict) => `| \`${verdict}\` | ${columns.map(([, pick]) => count(pick, (result) => result.verdict === verdict)).join(" | ")} |`).join("\n")}
| **Got as far as it could** | ${columns.map(([, pick]) => count(pick, (result, row) => result.verdict === row.goal)).join(" | ")} |

"As far as it could" is \`responds\` for the ${rows.filter((row) => row.goal === "responds").length} programs that have nothing to save, and \`remembers\` for the other ${rows.filter((row) => row.goal === "remembers").length}.

## Every program

| Program | Kind | ${columns.map(([name]) => name).join(" | ")} | Goal | Attempts | Seconds |
|---|---|${columns.map(() => "---|").join("")}---|---|---|
${rows.map((row) => `| ${cell(row.title)} | ${row.kind} | ${columns.map(([, pick]) => pick(row)?.verdict ?? "not run").join(" | ")} | ${row.goal} | ${(row.agent ?? row.fixes).attempts} | ${(row.agent ?? row.fixes).seconds} |`).join("\n")}

## Where it fell short

${missed.length === 0 ? "Nowhere." : `| Program | Reached | Why it stopped | What was seen | What the model said |\n|---|---|---|---|---|\n${missed.map((row) => { const last = row.agent ?? row.fixes; return `| ${cell(row.title)} | ${last.verdict} | ${last.stopped} | ${cell(last.why)} | ${cell(last.lastWord ?? "")} |`; }).join("\n")}`}
`;
}

if (import.meta.main) {
  const only = process.argv.slice(2);
  const model = modelFromEnv(process.env);
  const todo = PROGRAMS.filter(({ id }) => only.length === 0 || only.includes(id));
  const rows: Row[] = [];
  // A full run takes a while. With ATTIC_ROWS=FILE each row is kept as it comes, and the same command goes on after a crash.
  const kept = process.env.ATTIC_ROWS;
  if (kept && (await Bun.file(kept).exists())) rows.push(...(await Bun.file(kept).text()).trim().split("\n").map((line) => JSON.parse(line) as Row));
  const queue = todo.filter(({ id }) => !rows.some((row) => row.id === id));
  // DOS programs keep real time, so too many at once would slow each other down.
  await Promise.all(Array.from({ length: Math.max(2, Math.floor(navigator.hardwareConcurrency / 4)) }, async () => {
    for (let program = queue.shift(); program; program = queue.shift()) {
      const row = await measure(program, model);
      rows.push(row);
      if (kept) await appendFile(kept, JSON.stringify(row) + "\n");
      console.log(`${rows.length}/${todo.length} ${row.id}: ${row.defaults.verdict} -> ${row.fixes.verdict}${row.agent ? ` -> ${row.agent.verdict}` : ""} (${row.fixes.attempts} attempts, ${row.fixes.stopped}) ${row.fixes.why}`);
    }
  }));
  rows.sort((a, b) => todo.findIndex(({ id }) => id === a.id) - todo.findIndex(({ id }) => id === b.id));
  if (only.length > 0) process.exit(0);
  const emulators = (await import("emulators/package.json")).version;
  const evaluation: Evaluation = { ranAt: new Date().toISOString(), engine: `emulators ${emulators}, Bun ${Bun.version}`, computer: process.env.ATTIC_COMPUTER ?? `${process.platform}, ${navigator.hardwareConcurrency} cores`, model: model && [model.model, process.env.ATTIC_MODEL_THROUGH].filter(Boolean).join(", through "), modelFailures: rows.reduce((sum, row) => sum + (row.modelFailures ?? 0), 0), rows };
  await Bun.write(new URL("../docs/evaluation.json", import.meta.url), JSON.stringify(evaluation, null, 2) + "\n");
  await Bun.write(new URL("../docs/EVALUATION.md", import.meta.url), report(evaluation));
}
