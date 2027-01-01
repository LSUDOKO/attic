import type { Evidence, KeyStep, RunJob } from "../types";
import { readDisk, writeChanges } from "./disk";
import { type Frame, Machine, MachineGone } from "./machine";

const STAY_MS = 1_000;
const AFTER_STEP_MS = 2_500;
const STEP_QUIET_MS = 250;
const LAST_QUIET_MS = 1_000;
const WINDOW_MS = 1_200;
// Keys that move, choose, continue or open a menu in most programs. Those that often quit come late.
const PROBES = ["down", "f1", "tab", "1", "y", "n", "space", "enter", "f10", "alt+f", "escape"] as const;

// A program may be slow to write after it says so. This is how long a save may take to begin, and to end.
const SAVE_BEGINS_MS = 3_000;
const SAVE_ENDS_MS = 5_000;
const SAVE_QUIET_MS = 500;

const isBlank = (text: string | null) => text !== null && text.trim() === "";

/** Runs the program once from the disk in `folder`, does the steps, and writes what the program saved back to it. `onScreen` gets each screen as it is seen. */
export async function runJob(folder: string, job: RunJob, onScreen?: (screen: Evidence["screens"][number]) => void): Promise<Evidence> {
  const disk = await readDisk(folder);
  const evidence: Evidence = {
    config: job.config, answers: job.answers, screens: [], files: disk.files.map((file) => file.path), folders: disk.folders, filesChanged: [],
    exitedToPrompt: false, promptSeen: false, openedDos: false, hung: false, stayed: false, stepsDone: 0, answeredTo: null,
  };
  let machine: Machine | undefined;
  try {
    machine = await Machine.start({ config: job.config, ...disk, timeLimitMs: job.limitMs });
    const ended = await play(machine, job, evidence, onScreen);
    if (job.saves && !ended) await waitForSave(machine);
    evidence.openedDos = await machine.openedDos();
    evidence.promptSeen = machine.promptSeen;
    const changes = await machine.changes("start");
    await writeChanges(folder, changes);
    const gone = new Set(changes.deleted);
    evidence.filesChanged = [...changes.files.map((file) => file.path), ...gone].sort();
    evidence.files = [...new Set([...evidence.files, ...evidence.filesChanged])].filter((path) => !gone.has(path)).sort();
    evidence.folders = [...new Set([...evidence.folders, ...changes.folders])].sort();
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
async function play(machine: Machine, job: RunJob, evidence: Evidence, onScreen?: Parameters<typeof runJob>[2]): Promise<boolean> {
  const show = async (after: string, everyLetter = false) => {
    const shot = await machine.shot(everyLetter);
    evidence.screens.push({ ...shot, after });
    evidence.promptSeen = machine.promptSeen;
    onScreen?.(evidence.screens.at(-1)!);
    return shot;
  };

  let { phase } = await machine.launch(job.answers);
  if (phase === "running") {
    const wasBlank = isBlank(await machine.text());
    await Bun.sleep(STAY_MS);
    const now = await machine.look();
    // Between its first words and its first picture, a program may clear the screen and work for a while.
    phase = !wasBlank && isBlank(now.frame.text) && now.phase === "running" ? (await machine.launch([])).phase : now.phase;
  }
  const first = await show("start-up");
  if (phase === "ended") return true;
  evidence.hung = isBlank(first.text);
  evidence.stayed = !evidence.hung && !evidence.promptSeen;

  for (const [i, step] of job.steps.entries()) {
    if (!(await machine.press(step))) return (await machine.look()).phase === "ended";
    // What the last step leads to may take a moment longer, and is what counts.
    const isLast = i === job.steps.length - 1;
    ({ phase } = await machine.settle(AFTER_STEP_MS, isLast ? LAST_QUIET_MS : STEP_QUIET_MS));
    await show(describe(step), isLast);
    evidence.stepsDone++;
    // Keys sent after the program has ended would reach nobody, so the steps that are left don't count.
    if (phase === "ended") {
      // Its last words are still on the screen, and a plan may ask for them.
      const last = evidence.screens.at(-1)!.text ?? "";
      for (const left of job.steps.slice(i + 1)) {
        if (left.type !== "waitFor" || !last.includes(left.text)) break;
        evidence.screens.push({ ...evidence.screens.at(-1)!, after: describe(left) });
        evidence.stepsDone++;
      }
      return true;
    }
  }

  if (job.probe) await probe(machine, evidence, show);
  return false;
}

/** Stopping the machine in the middle of a save would lose it. */
async function waitForSave(machine: Machine) {
  const began = performance.now();
  let changed = (await machine.changes("start")).files.length > 0;
  let quietSince = began;
  await machine.changes("last");
  for (;;) {
    const now = performance.now();
    if (now - began > (changed ? SAVE_ENDS_MS : SAVE_BEGINS_MS) || (changed && now - quietSince > SAVE_QUIET_MS)) return;
    await Bun.sleep(100);
    if ((await machine.changes("last")).files.length > 0) [changed, quietSince] = [true, performance.now()];
  }
}

async function probe(machine: Machine, evidence: Evidence, show: (after: string) => Promise<unknown>) {
  let { settled, frame: before } = await machine.settle(AFTER_STEP_MS);
  const moving = settled ? new Set<string>() : await whatMoves(machine);
  // Without a still part, nothing can show whether a key did anything.
  if (!moving) return;
  for (const key of PROBES) {
    if (!settled) before = (await machine.look()).frame;
    await machine.press({ type: "key", key });
    const { phase, frame: after } = await machine.settle(settled ? AFTER_STEP_MS : WINDOW_MS, STEP_QUIET_MS);
    // Quitting when asked is neither a crash nor proof that the program answers.
    if (phase === "ended") return;
    if (answered(before, after, moving)) {
      await show(key);
      evidence.answeredTo = key;
      return;
    }
    before = after;
  }
}

function answered(before: Frame, after: Frame, moving: Set<string>): boolean {
  // A text screen that became a picture, or the other way round, has changed too.
  if (before.text === null || after.text === null) return before.hash !== after.hash;
  return changedCells(before.text, after.text).some((cell) => !moving.has(cell));
}

/** The cells of a text screen that change without any key, or null when that can't be told apart. */
async function whatMoves(machine: Machine): Promise<Set<string> | null> {
  const moving = new Set<string>();
  // First learn what moves. Then, for as long again, nothing new may start to.
  for (const learning of [true, false]) {
    let { text } = (await machine.look()).frame;
    for (const end = performance.now() + 2 * WINDOW_MS; performance.now() < end; await Bun.sleep(100)) {
      const now = (await machine.look()).frame.text;
      if (text === null || now === null) return null;
      for (const cell of changedCells(text, now)) {
        if (!learning && !moving.has(cell)) return null;
        moving.add(cell);
      }
      text = now;
    }
  }
  return moving;
}

/** Where two text screens differ. What the cursor covers can't be compared. Digits and colons that take each other's place are a clock or a counter, and say nothing. */
function changedCells(a: string, b: string): string[] {
  const [before, after] = [a.split("\n"), b.split("\n")];
  const hidden = (was: string, is: string) => /^(?:\d\d|: | :)$|\ufffd/.test(was + is);
  return before.flatMap((line, row) => {
    const other = after[row] ?? "";
    return Array.from({ length: Math.max(line.length, other.length) }, (_, column) => [line[column] ?? " ", other[column] ?? " ", `${row},${column}`] as const)
      .filter(([was, is]) => was !== is && !hidden(was, is)).map(([, , cell]) => cell);
  });
}

const describe = (step: KeyStep) => (step.type === "text" ? `typed ${step.text}` : step.type === "key" ? step.key : `saw ${step.text}`);
