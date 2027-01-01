import { type Attempt, type DecidedBy, type Outcome, repair, type RepairOptions } from "../repair/loop";
import { memoryFor } from "../repair/memory";
import type { RepairRow, RepairStore } from "../repair/store";
import type { Change, DiskFile } from "../types";
import type { Workshop } from "../workshop";

export type RepairEvent =
  | { type: "trying"; number: number; reason: string; decidedBy: DecidedBy; change: Change | null }
  | { type: "attempt"; attempt: Attempt }
  | { type: "finished"; repair: RepairRow };

export type NewRepair = Pick<RepairRow, "title" | "story" | "isPublic"> & Omit<RepairOptions, "workshop" | "signal" | "onStart" | "onAttempt" | "files"> & {
  disk: DiskFile[];
  /** Called with the good machine still on the workshop's disk. */
  afterwards?(id: string, outcome: Outcome): Promise<void>;
};

export class Busy extends Error {}

/** Runs one repair at a time, because there is one Bench, and tells everyone who is watching. */
export class Repairs {
  private current: { id: string; stop: AbortController; trying: RepairEvent | null; done: Promise<void> } | null = null;
  private readonly watchers = new Map<string, Set<(event: RepairEvent) => void>>();

  constructor(readonly store: RepairStore, private readonly workshop: Workshop, private readonly onFailure: (error: unknown) => void = () => {}) {}

  get running(): string | null {
    return this.current?.id ?? null;
  }

  start({ title, story, isPublic, disk, afterwards, ...options }: NewRepair): string {
    if (this.current) throw new Busy("Another repair is running. Wait for it, or stop it first.");
    const id = crypto.randomUUID();
    const stop = new AbortController();
    this.store.start({ id, title, story, isPublic });
    this.current = { id, stop, trying: null, done: Promise.resolve() };
    this.current.done = this.run(id, stop.signal, disk, { ...options, title, memory: memoryFor(options.memory, isPublic) }, afterwards);
    return id;
  }

  /** Resolves when the repair that is running, if any, has ended. */
  async finished() {
    await this.current?.done;
  }

  stop(id: string): boolean {
    if (this.current?.id !== id) return false;
    this.current.stop.abort();
    return true;
  }

  /** Sends what happens from now on. Returns the way to stop listening. */
  watch(id: string, send: (event: RepairEvent) => void): () => void {
    const all = this.watchers.get(id) ?? new Set();
    this.watchers.set(id, all.add(send));
    if (this.current?.id === id && this.current.trying) send(this.current.trying);
    return () => {
      all.delete(send);
      if (all.size === 0) this.watchers.delete(id);
    };
  }

  private async run(id: string, signal: AbortSignal, disk: DiskFile[], options: Omit<RepairOptions, "workshop" | "files">, afterwards: NewRepair["afterwards"]) {
    let outcome: Outcome | null = null;
    try {
      await this.workshop.load(disk);
      outcome = await repair({
        ...options, workshop: this.workshop, signal, files: disk.map((file) => file.path),
        onStart: (next) => this.tell(id, (this.current!.trying = { type: "trying", ...next })),
        onAttempt: (attempt) => {
          this.store.addAttempt(id, attempt);
          this.current!.trying = null;
          this.tell(id, { type: "attempt", attempt });
        },
      });
      await afterwards?.(id, outcome);
    } catch (error) {
      this.onFailure(error);
    } finally {
      this.store.finish(id, outcome);
      this.current = null;
      this.tell(id, { type: "finished", repair: this.store.get(id)! });
    }
  }

  private tell(id: string, event: RepairEvent) {
    for (const send of this.watchers.get(id) ?? []) send(event);
  }
}
