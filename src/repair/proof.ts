import { randomInt } from "node:crypto";
import { z } from "zod";
import { type Answer, type Evidence, KeyStep, type MachineConfig, type RunJob } from "../types";

/** Where the word goes in the keys. Whoever wrote the plan never learns what replaced it. */
export const TOKEN = "{{TOKEN}}";
export const hasToken = (step: KeyStep) => JSON.stringify(step).toUpperCase().includes("TOKEN}}");

/** How to make a record and how to find it again. It comes from the owner, the corpus list or the model. */
export const ProofPlan = z.strictObject({
  save: z.array(KeyStep).min(1).max(40),
  open: z.array(KeyStep).max(20),
  token: z.strictObject({ letters: z.enum(["any", "letters", "digits"]), length: z.int().min(6).max(16) }),
}).superRefine((plan, context) => {
  const holders = plan.save.filter(hasToken);
  if (holders.length !== 1 || holders[0]!.type !== "text" || holders[0]!.text.split(TOKEN).length !== 2) {
    context.addIssue({ code: "custom", path: ["save"], message: `exactly one text step must hold ${TOKEN} once` });
  }
  if (plan.open.some(hasToken)) context.addIssue({ code: "custom", path: ["open"], message: "the keys that reopen the record must not hold the word" });
});
export type ProofPlan = z.infer<typeof ProofPlan>;

export type ProofRound = { token: string; save: Evidence; open: Evidence | null; failed: string | null };

const ALPHABETS = { any: "ABCDEFGHJKLMNPQRTUVWXYZ2346789", letters: "ABCDEFGHJKLMNPQRTUVWXYZ", digits: "123456789" };
const ROUNDS = 2;
const START_MS = 20_000;
const STEP_MS = 3_500;
const MOST_MS = 120_000;

/** The outcome of typing a random word, restarting, and looking for it. Only `Proof.attempt` can make one. */
export class Proof {
  private constructor(readonly config: MachineConfig, readonly answers: readonly Answer[], readonly plan: ProofPlan, readonly rounds: readonly ProofRound[]) {
    Object.freeze(this);
  }

  get passed(): boolean {
    return this.rounds.length === ROUNDS && this.rounds.every((round) => round.failed === null);
  }

  get failed(): string | null {
    return this.rounds.find((round) => round.failed)?.failed ?? null;
  }

  /** A proof for one machine says nothing about another. */
  isFor({ config, answers }: Evidence): boolean {
    return Bun.deepEquals(this.config, config) && Bun.deepEquals(this.answers, answers);
  }

  /** A text the plan said a key would bring up did come up, and wasn't there before that key. */
  get answered(): boolean {
    const screens = this.rounds[0]?.save.screens ?? [];
    return this.plan.save.some((step, i) => {
      if (step.type !== "waitFor" || !screens[i + 1]) return false;
      const lastKey = this.plan.save.findLastIndex((earlier, j) => j < i && earlier.type !== "waitFor");
      return lastKey >= 0 && !screens[lastKey]!.text?.includes(step.text);
    });
  }

  /**
   * `run` must start a new computer each time from the disk the last run left behind.
   * The records it makes stay on that disk, so the caller restores a checkpoint afterwards.
   * `cleanDisk` does the same between the rounds, because a program may ask before it writes over the first record.
   */
  static async attempt(run: (job: RunJob) => Promise<Evidence>, config: MachineConfig, answers: Answer[], untrusted: ProofPlan, cleanDisk?: () => Promise<void>): Promise<Proof> {
    const plan = ProofPlan.parse(untrusted);
    const rounds: ProofRound[] = [];
    while (rounds.length < ROUNDS && !rounds.at(-1)?.failed) {
      if (rounds.length > 0) await cleanDisk?.();
      rounds.push(await playRound(run, { config, answers, probe: false }, plan));
    }
    return new Proof(structuredClone(config), structuredClone(answers), plan, rounds);
  }
}

/** One word, saved and looked for. A round alone is never a `Proof`, so a word that somebody chose can't change a verdict. */
export async function playRound(run: (job: RunJob) => Promise<Evidence>, job: Pick<RunJob, "config" | "answers" | "probe">, plan: ProofPlan, token = makeToken(plan.token)): Promise<ProofRound> {
  const steps = plan.save.map((step) => (step.type === "text" ? { ...step, text: step.text.replace(TOKEN, token) } : step));

  const save = await run({ ...job, steps, saves: true, limitMs: limitFor(steps) });
  const saveFailed = checkSave(save, steps.length, token);
  if (saveFailed) return { token, save, open: null, failed: saveFailed };

  const open = await run({ ...job, steps: plan.open, saves: false, limitMs: limitFor(plan.open) });
  return { token, save, open, failed: checkOpen(open, plan.open.length, token) };
}

// A picture that never rests makes every step take its full time.
const limitFor = (steps: KeyStep[]) => Math.min(MOST_MS, START_MS + steps.length * STEP_MS);

function checkSave(save: Evidence, steps: number, token: string): string | null {
  if (save.hung || !save.stayed) return "The program did not run long enough to type anything.";
  if (save.promptSeen) return "A DOS prompt appeared while saving, so the keys may not have reached the program.";
  if (save.openedDos) return "The program opened DOS while saving, so DOS may have kept the word.";
  if (save.stepsDone < steps) return `The keys for making a record stopped working at step ${save.stepsDone + 1}.`;
  if (save.filesChanged.length === 0) return "No file on the disk changed.";
  if (inName(save, token)) return "The word became the name of a file or folder, which doesn't show that the record was saved.";
  return null;
}

function checkOpen(open: Evidence, steps: number, token: string): string | null {
  if (open.hung || !open.stayed) return "The program did not start again after the restart.";
  if (open.promptSeen) return "A DOS prompt appeared while looking for the record.";
  if (open.openedDos) return "The program opened DOS while looking for the record, so DOS may have shown the word.";
  if (open.exitedToPrompt) return "The program ended before the record could be read.";
  if (open.stepsDone < steps) return `The keys for finding the record stopped working at step ${open.stepsDone + 1}.`;
  if (inName(open, token)) return "The word is in the name of a file or folder, which doesn't show that the record was saved.";
  // Only the last screen counts. Every extra page of digits would be one more chance to match by luck.
  if (!open.screens.at(-1)?.text?.toUpperCase().includes(token)) return "The word was not on the screen after the restart.";
  return null;
}

// DOS cuts a name to 8 letters and 3 more, so the start of the word is enough to be suspicious.
export function inName({ files, folders }: Pick<Evidence, "files" | "folders">, token: string): boolean {
  return [...files, ...folders].some((path) => path.toUpperCase().replace(/[^A-Z0-9]/g, "").includes(token.slice(0, 5)));
}

function makeToken({ letters, length }: ProofPlan["token"]): string {
  const alphabet = ALPHABETS[letters];
  return Array.from({ length }, () => alphabet[randomInt(alphabet.length)]).join("");
}
