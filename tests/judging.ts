import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runJob } from "../src/engine/job";
import { judge } from "../src/repair/judge";
import { Proof, type ProofPlan } from "../src/repair/proof";
import { type Answer, DEFAULT_CONFIG, type MachineConfig, type RunJob } from "../src/types";
import { type Program, press, programFile, text, waitFor } from "./programs";

export const LEDGER_PLAN: ProofPlan = {
  save: [waitFor("Choose:"), text("1"), waitFor("Customer name:"), text("{{TOKEN}}"), press("enter"), waitFor("Record saved")],
  open: [waitFor("Choose:"), text("2"), waitFor("Records on file:")],
  token: { letters: "any", length: 8 },
};

type Setup = { config?: Partial<MachineConfig>; answers?: Answer[]; files?: Record<string, string>; prepare?(folder: string): Promise<void> };
/** Judges a program from a fresh disk, with a proof attempt when there is a plan. */
export async function judged(command: string, plan: ProofPlan | null, { config, answers = [], files = {}, prepare }: Setup = {}) {
  const folder = await mkdtemp(join(tmpdir(), "attic-judge-"));
  try {
    const name = command.split(".")[0] as Program;
    if (!(command in files)) await Bun.write(join(folder, command), (await programFile(name)).contents);
    for (const [path, contents] of Object.entries(files)) await Bun.write(join(folder, path), contents.replaceAll("\n", "\r\n"));
    await prepare?.(folder);
    const full = { ...DEFAULT_CONFIG, ...config, command };
    const run = (job: RunJob) => runJob(folder, job);
    const proof = plan && (await Proof.attempt(run, full, answers, plan));
    const evidence = await run({ config: full, answers, steps: [], probe: true, saves: false, limitMs: 30_000 });
    return { verdict: judge(evidence, proof), proof, evidence };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
