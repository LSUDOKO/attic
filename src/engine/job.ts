import type { Evidence, KeyStep, RunJob } from "../types";
import { readDisk, writeChanges } from "./disk";
import { type Frame, Machine, MachineGone } from "./machine";

const STAY_MS = 1_000;
const AFTER_STEP_MS = 2_500;
const STEP_QUIET_MS = 250;
// Keys that move, continue or choose in most programs. Escape is last, because it often quits.
const PROBES = ["down", "enter", "space", "f1", "tab", "1", "y", "n", "escape"] as const;

const PROMPT = /^[A-Z]:\\[^<>|"]*>/m;
const isBlank = (text: string | null) => text !== null && text.trim() === "";

/** Runs the program once from the disk in `folder`, does the steps, and writes what the program saved back to it. */
export async function runJob(folder: string, job: RunJob): Promise<Evidence> {
  const disk = await readDisk(folder);
  const evidence: Evidence = {
    screens: [], files: disk.files.map((file) => file.path), filesChanged: [],
    exitedToPrompt: false, promptSeen: false, hung: false, stayed: false, stepsDone: 0, answeredTo: null,
  };
  let machine: Machine | undefined;
  try {
    machine = await Machine.start({ config: job.config, ...disk, timeLimitMs: job.limitMs });
    const ended = await play(machine, job, evidence);
    const changes = await machine.changes("start");
    await writeChanges(folder, changes);
    const gone = new Set(changes.deleted);
    evidence.filesChanged = [...changes.files.map((file) => file.path), ...gone].sort();
    evidence.files = [...new Set([...evidence.files, ...evidence.filesChanged])].filter((path) => !gone.has(path)).sort();
    evidence.exitedToPrompt = ended || evidence.promptSeen;
  } catch (error) {
    if (!(error instanceof MachineGone)) throw error;
    evidence.hung = true;
    evidence.stayed = false;
  } finally {
    await machine?.stop();
  }
  return evidence;
}

/** Returns whether the program ended. */
async function play(machine: Machine, job: RunJob, evidence: Evidence): Promise<boolean> {
  const show = async (after: string) => {
    const shot = await machine.shot();
    evidence.screens.push({ ...shot, after });
    evidence.promptSeen ||= PROMPT.test(shot.text ?? "");
    return shot;
  };

  let { phase } = await machine.launch(job.answers);
  if (phase === "running") {
    await Bun.sleep(STAY_MS);
    ({ phase } = await machine.look());
  }
  const first = await show("start-up");
  if (phase === "ended") return true;
  evidence.hung = isBlank(first.text);
  evidence.stayed = !evidence.hung && !evidence.promptSeen;

  for (const step of job.steps) {
    if (!(await machine.press(step))) return (await machine.look()).phase === "ended";
    ({ phase } = await machine.settle(AFTER_STEP_MS, STEP_QUIET_MS));
    await show(describe(step));
    evidence.stepsDone++;
    // Keys sent after the program has ended would reach nobody, so the steps that are left don't count.
    if (phase === "ended") return true;
  }

  if (job.probe) await probe(machine, evidence, show);
  return false;
}

async function probe(machine: Machine, evidence: Evidence, show: (after: string) => Promise<unknown>) {
  let before = await machine.settle(AFTER_STEP_MS);
  for (const key of PROBES) {
    // A picture that moves on its own can't show whether a key did anything.
    if (!before.settled) return;
    await machine.press({ type: "key", key });
    const after = await machine.settle(AFTER_STEP_MS, STEP_QUIET_MS);
    // Quitting when asked is neither a crash nor proof that the program answers.
    if (after.phase === "ended") return;
    if (sameScreen(before.frame, after.frame)) {
      before = after;
      continue;
    }
    await show(key);
    evidence.answeredTo = key;
    return;
  }
}

function sameScreen(a: Frame, b: Frame): boolean {
  return a.text === null || b.text === null ? a.hash === b.hash : cleaned(a.text) === cleaned(b.text);
}

// The blinking cursor is the only thing on a text screen that changes without the program.
const cleaned = (text: string) => text.replaceAll("\ufffd", " ");

const describe = (step: KeyStep) => (step.type === "text" ? `typed ${step.text}` : step.type === "key" ? step.key : `saw ${step.text}`);
