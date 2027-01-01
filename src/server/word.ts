import { rm } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { type Disk, writeChanges } from "../engine/disk";
import { runJob } from "../engine/job";
import { hasToken, inName, playRound, type ProofPlan, type ProofRound } from "../repair/proof";
import type { Evidence, RunJob } from "../types";
import type { Recipe } from "../workshop";

/** A visitor's own word. Checked before it is made upper case, because that can turn one letter into two. */
export const Word = z.string().regex(/^[A-Za-z]{3,8}$/).transform((word) => word.toUpperCase());

/** The longest word that fits, out of what somebody said, or nothing. José becomes JOSE, because the old programs take only A to Z. */
export const wordIn = (said: string): string =>
  said.normalize("NFD").split(/\s+/).map((word) => word.replace(/[^A-Za-z]/g, "").toUpperCase()).filter((word) => Word.safeParse(word).success).reduce((best, word) => (word.length > best.length ? word : best), "");

const LIMIT_MS = 90_000;
const KEEP_MS = 10 * 60_000;
const STEPS = ["typed", "saved", "thrown away", "started", "opened", "found"] as const;

export type WordStep = {
  name: (typeof STEPS)[number];
  state: "waiting" | "running" | "done" | "failed";
  /** When it was done or failed, in milliseconds since the start. */
  atMs: number | null;
  screens: Evidence["screens"];
};
/** What the visitor's page shows. */
export type WordRun = {
  id: string; slug: string; title: string; word: string;
  /** `stopped` says nothing about the program: the time was up, the computer froze, or something broke on our side. */
  state: "running" | "found" | "not-found" | "stopped";
  answer: string | null;
  tookMs: number | null;
  limitMs: number;
  steps: WordStep[];
};
type NewRun = { visitor: string; slug: string; word: string; plan: ProofPlan; disk: Disk; recipe: Recipe };

/** Finding a word that was there all along would prove nothing. The recorded proof shows every screen and file name that will come by. */
export function alreadyThere(word: string, disk: Disk, recorded: readonly ProofRound[]): boolean {
  return inName({ files: disk.files.map(({ path }) => path), folders: disk.folders }, word)
    || disk.files.some(({ contents }) => Buffer.from(contents).toString("latin1").toUpperCase().includes(word))
    || recorded.some(({ token, save, open }) => [save, ...(open ? [open] : [])].some((run) =>
      inName(run, word) || run.screens.some(({ text }) => text?.toUpperCase().replaceAll(token, " ").includes(word))));
}

/** The runs of visitors who try their own word. They live in memory only, and are forgotten soon after. */
export class WordRuns {
  private readonly runs = new Map<string, { visitor: string; view: WordRun }>();
  private readonly busy = new Map<string, Promise<void>>();

  private constructor(private readonly root: string, private readonly onFailure: (error: unknown) => void, private readonly limitMs: number, private readonly keepMs: number) {}

  /** A crash may have left disks with somebody's word on them, so they go first. */
  static async open(data: string, onFailure: (error: unknown) => void = () => {}, { limitMs = LIMIT_MS, keepMs = KEEP_MS } = {}): Promise<WordRuns> {
    const root = join(data, "words");
    await rm(root, { recursive: true, force: true });
    return new WordRuns(root, onFailure, limitMs, keepMs);
  }

  isBusy(visitor: string): boolean {
    return this.busy.has(visitor);
  }

  get(id: string, visitor: string | null): WordRun | null {
    const run = this.runs.get(id);
    return run && run.visitor === visitor ? run.view : null;
  }

  /** Resolves when nothing is running any more. */
  async finished() {
    await Promise.all(this.busy.values());
  }

  /** `over` is called once, when the last computer is off and the disk is gone. */
  start(run: NewRun, over: () => void): string {
    const id = crypto.randomUUID();
    const view: WordRun = {
      id, slug: run.slug, title: run.recipe.title, word: run.word, state: "running", answer: null, tookMs: null, limitMs: this.limitMs,
      steps: STEPS.map((name, i) => ({ name, state: i === 0 ? "running" : "waiting", atMs: null, screens: [] })),
    };
    this.runs.set(id, { visitor: run.visitor, view });
    this.busy.set(run.visitor, this.play(run, view, over));
    return id;
  }

  private async play({ visitor, word, plan, disk, recipe }: NewRun, view: WordRun, over: () => void) {
    const began = performance.now();
    const since = () => Math.round(performance.now() - began);
    const folder = join(this.root, view.id);
    const current = () => view.steps.find(({ state }) => state === "running")!;
    const end = (state: "done" | "failed") => {
      const step = current();
      [step.state, step.atMs] = [state, since()];
      if (state === "done" && step !== view.steps.at(-1)) view.steps[view.steps.indexOf(step) + 1]!.state = "running";
    };

    const keys = forAnyLength(plan);
    // A busy computer may draw the word a moment after the last key, so the last step waits for it. Nothing types it there.
    const open = { ...keys, open: [...keys.open, { type: "waitFor" as const, text: word }] };
    const typedAt = keys.save.findIndex(hasToken);
    let computers = 0;
    /** Each call is a new computer that gets nothing but the disk. */
    const run = (job: RunJob) => {
      const second = ++computers === 2;
      if (second) {
        // The round only comes here when the save was good, and the first computer is off by then.
        end("done");
        end("done");
      }
      let seen = 0;
      return runJob(folder, { ...job, limitMs: Math.max(1, Math.min(job.limitMs, this.limitMs - since())) }, (screen) => {
        current().screens.push(screen);
        seen++;
        if (!second && seen === typedAt + 2) end("done");
        if (second && seen === 1) end("done");
        if (second && seen === keys.open.length + 1) end("done");
      });
    };

    let result: Pick<WordRun, "state" | "answer">;
    try {
      await writeChanges(folder, { ...disk, deleted: [] });
      const round = await playRound(run, { config: recipe.config, answers: recipe.answers, probe: false }, open, word);
      const wasThere = round.save.screens.slice(0, typedAt + 1).some(({ text }) => text?.toUpperCase().includes(word));
      if (round.failed && since() >= this.limitMs) result = { state: "stopped", answer: `It took longer than ${this.limitMs / 1000} seconds, so Attic stopped. That says nothing about the program.` };
      // A slow or broken computer of ours looks the same as a frozen program, so nothing is said about the program.
      else if ((round.open ?? round.save).hung) result = { state: "stopped", answer: "The old computer stopped answering, so Attic could not finish. That says nothing about the program. Try again." };
      else if (round.failed) result = { state: "not-found", answer: `Attic did not find “${word}”. ${round.open?.stepsDone === keys.open.length && !round.open.hung && !round.open.exitedToPrompt ? "The word was not on the screen after the restart." : round.failed}` };
      else if (wasThere) result = { state: "not-found", answer: `“${word}” was on the screen before Attic typed it, so this proves nothing. Try another word.` };
      else result = { state: "found", answer: `Attic found “${word}” on a new computer that got nothing but the disk. The program really saved it.` };
    } catch (error) {
      this.onFailure(error);
      result = { state: "stopped", answer: "Something broke on our side, so Attic stopped. That says nothing about the program." };
    }
    await rm(folder, { recursive: true, force: true }).catch(this.onFailure);
    end(result.state === "found" ? "done" : "failed");
    Object.assign(view, result, { tookMs: since() });
    this.busy.delete(visitor);
    over();
    setTimeout(() => this.runs.delete(view.id), this.keepMs).unref();
  }
}

/** A step like `wait col 11` counts the letters of the word it was written for. Another word never gets there, and the proof doesn't need it. */
function forAnyLength(plan: ProofPlan): ProofPlan {
  const typedAt = plan.save.findIndex(hasToken);
  return { ...plan, save: plan.save.filter((step, i) => i < typedAt || step.type !== "waitFor" || !/\d/.test(step.text)) };
}
