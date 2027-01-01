import { type Change, type Evidence, isBetter, type MachineConfig, type RunJob, type Verdict } from "../types";
import { type Answer, isDiskChange, type Workshop } from "../workshop";
import { type Fix, guesses, knownFixes, type Situation } from "./fixes";
import { judge } from "./judge";
import { failureIn, firstScreenIn, lessonsFrom, type Memory, type WayToSave } from "./memory";
import { Proof, type ProofPlan, type ProofRound } from "./proof";

export const LIMITS = { attempts: 12, minutes: 10 };
const PROBE_RUN_MS = 45_000;
const LEAST_USEFUL_MS = 3_000;

export type DecidedBy = "start" | "known-fix" | "memory" | "guess" | "model" | "owner";

export type Attempt = {
  number: number;
  reason: string;
  decidedBy: DecidedBy;
  /** Null for the first attempt, and when only the way to save a record is new. */
  change: Change | null;
  before: MachineConfig;
  evidence: Evidence;
  proof: { plan: ProofPlan; rounds: readonly ProofRound[]; failed: string | null } | null;
  verdict: Verdict;
  /** False means the machine was rolled back. */
  kept: boolean;
  tookMs: number;
};

/** The state every new attempt starts from: the settings, and the changes to apply to a clean disk. */
export type Setup = { config: MachineConfig; changes: Change[] };

export type StopReason = "remembers" | "nothing to save" | "no way to check saving" | "attempt limit" | "time limit" | "nothing left to try" | "stopped by the owner";
export type Outcome = {
  verdict: Verdict; setup: Setup; attempts: Attempt[]; stopped: StopReason;
  /** Why the model had nothing more to suggest, in its own words. An explanation only: nothing is decided by it. */
  lastWord: string | null;
};

/** What the model may answer: one change to the machine, or a way to make and find a record. */
export type Idea = { reason: string; change: Change } | { reason: string; plan: ProofPlan };
export type GaveUp = { gaveUp: string };
export type Advisor = (question: { situation: Situation; setup: Setup; attempts: Attempt[]; needsPlan: boolean; signal: AbortSignal }) => Promise<Idea | GaveUp | null>;

export type RepairOptions = {
  workshop: Workshop;
  config: MachineConfig;
  programs: string[];
  /** Every file on the clean disk. */
  files: string[];
  /** How to make and find a record, when the owner or a list already knows. */
  plan?: ProofPlan;
  /** The owner says it never saved anything, as with many games. Then `responds` is as good as it gets. */
  savesNothing?: boolean;
  advisor?: Advisor;
  /** The program's name, for the memory. It keeps only the names of free programs on our list. */
  title?: string;
  /** What earlier repairs learned. Pass it through `memoryFor`, because it sends the old screen away. */
  memory?: Memory;
  /** Turned off only to measure what a program does with the default settings. */
  useKnownFixes?: boolean;
  limits?: { attempts: number; minutes: number };
  signal?: AbortSignal;
  onStart?(next: { number: number; reason: string; decidedBy: DecidedBy; change: Change | null }): void;
  onAttempt?(attempt: Attempt): void;
};

type Try = { decidedBy: DecidedBy; reason: string; change: Change | null; plan: ProofPlan | null };

export const answersOf = (setup: Setup) => setup.changes.filter((change): change is Answer => change.kind === "answerPrompt");

/** Adds one change to a setup. */
export function withChange({ config, changes }: Setup, change: Change): Setup {
  if (change.kind === "set") return { config: { ...config, [change.field]: change.value }, changes };
  return { config, changes: [...changes, change] };
}

/** Whether a change fits this disk. A file that is already there is never replaced, and a file can't become a folder. */
export function isPossible(change: Change, files: string[]): boolean {
  if (change.kind === "set") return change.field !== "command" || files.includes(change.value);
  if (change.kind === "answerPrompt") return true;
  const target = change.kind === "makeFolder" ? change.path : change.to;
  if (files.some((file) => target === file || target.startsWith(`${file}/`))) return false;
  return change.kind === "makeFolder" || (files.includes(change.from) && !files.some((file) => file.startsWith(`${target}/`)));
}

/** The same text for the same machine, whatever order its fields were written in. */
function fingerprint(setup: Setup, plan: ProofPlan | null): string {
  const sorted = (_: string, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value;
  return Bun.hash(JSON.stringify([setup, plan], sorted)).toString(36);
}

/** Try, judge, roll back or keep, and try again, until the program remembers or a limit is reached. */
export async function repair(options: RepairOptions): Promise<Outcome> {
  const { workshop, programs, files, advisor, memory, signal, useKnownFixes = true, limits = LIMITS } = options;
  const deadline = performance.now() + limits.minutes * 60_000;
  const timeLeft = () => deadline - performance.now();
  const clean = await workshop.checkpoint("clean machine");

  let setup: Setup = { config: options.config, changes: [] };
  let plan = options.plan ?? null;
  let best: Attempt | null = null;
  const attempts: Attempt[] = [];
  const tried = new Set<string>();
  const failures = new Set<string>();
  const remembered = new Map<string, Change[]>();
  let memoryWorks = true;
  let askedForWay = false;
  let lastWord: string | null = null;
  // Runs leave their own keys and words in the program's data, so the disk always ends up clean, with only the kept changes.
  const finish = async (stopped: StopReason): Promise<Outcome> => {
    await prepare(setup);
    // Not waited for. What was learned is worth nothing to this repair.
    if (memory && best && best.verdict !== "dead") void memory.learn(lessonsFrom(attempts, files), wayOf(best));
    return { verdict: best?.verdict ?? "dead", setup, attempts, stopped, lastWord: stopped === "nothing left to try" ? lastWord : null };
  };

  // Every run is cut short when the time is up, so one slow program can't stretch the limit.
  const run = (job: RunJob): Promise<Evidence> => workshop.run({ ...job, limitMs: Math.round(Math.max(1_000, Math.min(job.limitMs, timeLeft()))) });
  const prepare = async (next: Setup) => {
    await workshop.restore(clean);
    await workshop.change(next.changes.filter(isDiskChange));
  };

  let next: Try | null = { decidedBy: "start", reason: "Start it as it is, to see what happens.", change: null, plan: null };
  while (next) {
    const began = performance.now();
    const nextSetup: Setup = next.change ? withChange(setup, next.change) : setup;
    const nextPlan: ProofPlan | null = next.plan ?? plan;
    tried.add(fingerprint(nextSetup, nextPlan));
    options.onStart?.({ number: attempts.length + 1, reason: next.reason, decidedBy: next.decidedBy, change: next.change });

    await prepare(nextSetup);
    const answers = answersOf(nextSetup);
    const evidence = await run({ config: nextSetup.config, answers, steps: [], probe: true, saves: false, limitMs: PROBE_RUN_MS });
    let proof: Proof | null = null;
    if (nextPlan && judge(evidence) !== "dead") {
      // The probe pressed keys, so the proof starts from a clean disk again.
      await prepare(nextSetup);
      proof = await Proof.attempt(run, nextSetup.config, answers, nextPlan, () => prepare(nextSetup));
    }

    const verdict = judge(evidence, proof);
    const failure = failureText(evidence);
    // Keep a change when the verdict is better, or when it got past one failure to one we haven't seen.
    const kept: boolean = !best || isBetter(verdict, best.verdict)
      || (verdict === best.verdict && next.change !== null && verdict === "dead" && failure !== "" && !failures.has(failure))
      || (verdict === best.verdict && proof !== null && proofSteps(proof) > (best.proof ? stepsIn(best.proof.rounds) : 0));
    failures.add(failure);

    const attempt: Attempt = {
      number: attempts.length + 1, reason: next.reason, decidedBy: next.decidedBy, change: next.change, before: setup.config, evidence,
      proof: proof && { plan: proof.plan, rounds: proof.rounds, failed: proof.failed },
      verdict, kept, tookMs: Math.round(performance.now() - began),
    };
    attempts.push(attempt);
    if (kept) [best, setup, plan] = [attempt, nextSetup, nextPlan];
    options.onAttempt?.(attempt);

    if (verdict === "remembers") return finish("remembers");
    if (signal?.aborted) return finish("stopped by the owner");
    if (best!.verdict === "responds" && (options.savesNothing || (!plan && !advisor && (!memory || askedForWay)))) {
      return finish(options.savesNothing ? "nothing to save" : "no way to check saving");
    }
    if (timeLeft() < LEAST_USEFUL_MS) return finish("time limit");
    if (attempts.length >= limits.attempts) return finish("attempt limit");
    next = await choose(best!);
  }
  if (signal?.aborted) return finish("stopped by the owner");
  if (timeLeft() < LEAST_USEFUL_MS) return finish("time limit");
  return finish(best!.verdict === "responds" && !plan && !advisor ? "no way to check saving" : "nothing left to try");

  async function choose(from: Attempt): Promise<Try | null> {
    const situation: Situation = { config: setup.config, evidence: from.evidence, programs };
    const isNew = (fix: Fix) => isPossible(fix.change, files) && !tried.has(fingerprint(withChange(setup, fix.change), plan));
    if (useKnownFixes) {
      const known = knownFixes(situation).find(isNew);
      if (known) return { ...known, decidedBy: "known-fix", plan: null };
    }
    const stop = AbortSignal.any([AbortSignal.timeout(Math.max(1, Math.round(timeLeft()))), ...(signal ? [signal] : [])]);
    const change = (await recall(from, stop)).find((change) => isNew({ change, reason: "" }));
    if (change) return { decidedBy: "memory", reason: "An earlier repair that ended on a screen like this one kept this change.", change, plan: null };
    const way = await recallWay(from, stop);
    if (way && !tried.has(fingerprint(setup, way.plan))) {
      const where = way.title ? `in ${way.title}` : "in an earlier repair";
      return { decidedBy: "memory", reason: `These keys saved a record ${where}, which starts on a screen like this one.`, change: null, plan: way.plan };
    }
    if (advisor) {
      const needsPlan = from.verdict !== "dead";
      lastWord = null;
      // An idea that was already tried gets one more chance to be a new one.
      for (let asked = 0; asked < 2; asked++) {
        const idea = await advisor({ situation, setup, attempts, needsPlan, signal: stop });
        if (!idea) break;
        if ("gaveUp" in idea) {
          lastWord = idea.gaveUp;
          break;
        }
        if ("plan" in idea) {
          if (!tried.has(fingerprint(setup, idea.plan))) return { decidedBy: "model", reason: idea.reason, change: null, plan: idea.plan };
        } else if (isNew(idea)) return { ...idea, decidedBy: "model", plan: null };
      }
    }
    if (useKnownFixes) {
      const guess = guesses(situation).find(isNew);
      if (guess) return { ...guess, decidedBy: "guess", plan: null };
    }
    return null;
  }

  /** Asked once in a repair, because every wrong way costs an attempt. */
  async function recallWay(from: Attempt, stop: AbortSignal): Promise<Omit<WayToSave, "screen"> | null> {
    if (!memory || askedForWay || plan || options.savesNothing || from.verdict === "dead") return null;
    askedForWay = true;
    const screen = firstScreenIn(from, files);
    return screen ? memory.recallWay(screen, stop) : null;
  }

  function wayOf(kept: Attempt): WayToSave | null {
    const screen = kept.verdict === "remembers" && kept.proof ? firstScreenIn(kept, files) : null;
    return screen ? { screen, plan: kept.proof!.plan, title: options.title ?? null } : null;
  }

  /** Asked once for each failure. After one problem it is left alone, so it can't use up the time. */
  async function recall(from: Attempt, stop: AbortSignal): Promise<Change[]> {
    const failure = memory && memoryWorks && from.verdict === "dead" ? failureIn(from, files) : null;
    if (!memory || !failure) return [];
    if (!remembered.has(failure)) {
      const found = await memory.recall(failure, stop);
      memoryWorks = found !== null;
      remembered.set(failure, found ?? []);
    }
    return remembered.get(failure)!.map((change) => (change.kind === "set" && change.field === "env" ? { ...change, value: { ...setup.config.env, ...change.value } } : change));
  }
}

/** The words a failed run ended on, without what changes from one run to the next. */
function failureText(evidence: Evidence): string {
  return (evidence.screens.at(-1)?.text ?? "").replace(/[\ufffd\d]/g, "").replace(/\s+/g, " ").trim();
}

const stepsIn = (rounds: readonly ProofRound[]) => rounds.reduce((sum, round) => sum + round.save.stepsDone + (round.open?.stepsDone ?? 0), 0);
const proofSteps = (proof: Proof) => stepsIn(proof.rounds);
