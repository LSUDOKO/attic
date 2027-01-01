import { z } from "zod";
import { Change, type DiskFile, type Evidence, MachineConfig, type RunJob } from "../types";

export type Answer = Extract<Change, { kind: "answerPrompt" }>;
export type DiskChange = Extract<Change, { kind: "makeFolder" | "copyFile" }>;
export const isDiskChange = (change: Change): change is DiskChange => change.kind === "makeFolder" || change.kind === "copyFile";

/** What a family needs to start the repaired program: how to set the computer up, and which questions to answer. */
export const Recipe = z.strictObject({
  title: z.string().min(1).max(80),
  config: MachineConfig,
  answers: z.array(Change.refine((change): change is Answer => change.kind === "answerPrompt")).max(10),
  /** What the owner remembered, for the family to read above their program. */
  story: z.string().max(2_000).optional(),
});
export type Recipe = { title: string; config: MachineConfig; answers: Answer[]; story?: string };

/** The place where one old computer is repaired. `local` uses folders. `sprite` uses Fly.io checkpoints. */
export interface Workshop {
  /** Puts these files, and nothing else, on the disk. */
  load(files: DiskFile[]): Promise<void>;
  checkpoint(label: string): Promise<string>;
  restore(id: string): Promise<void>;
  /** Makes folders and copies files on the disk. */
  change(changes: DiskChange[]): Promise<void>;
  /** Starts a new computer from the disk, and leaves what the program saved on it. */
  run(job: RunJob): Promise<Evidence>;
  /** Whether the family can get a copy here. */
  readonly canHandOver: boolean;
  /** Gives the family their own copy, which no later repair can touch. */
  handOver(name: string, recipe: Recipe): Promise<{ url: string }>;
  /** Deletes the family's copy, with everything they saved. Fine when it is already gone. */
  forget(name: string): Promise<void>;
}
