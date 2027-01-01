import { readDisk, writeChanges } from "../engine/disk";
import { Machine, type StopReason } from "../engine/machine";
import type { KeyStep } from "../types";
import type { Recipe } from "../workshop";

const FRAME_MS = 60;
const SAVE_MS = 2_000;
/** A page that reloads finds its machine still running. After this it is saved and stopped, because an open one costs money. */
const EMPTY_MS = 15_000;

export type Picture = { width: number; height: number; text: string | null; png: Uint8Array };
export type Watcher = {
  picture(picture: Picture): void;
  /** Everything the program wrote so far is on our disk. */
  saved(): void;
  over(reason: Ending): void;
};
export type Ending = StopReason | "program ended" | "could not start" | "could not save";

export class Full extends Error {}

/** The running computers that people are using. There is never more than one for the same disk. */
export class LiveMachines {
  private readonly open = new Map<string, LiveMachine>();
  private borrowed = 0;

  constructor(private readonly max: number) {}

  get running() {
    return this.open.size + this.borrowed;
  }

  /** Takes the place of one computer that nobody watches live. Returns the way to give it back. */
  borrow(): () => void {
    if (this.running >= this.max) throw new Full("All computers are in use.");
    this.borrowed++;
    return () => void this.borrowed--;
  }

  has(folder: string) {
    return this.open.has(folder);
  }

  /** Joins the computer that uses this disk, or starts it. */
  join(folder: string, recipe: Recipe, limitMs: number, watcher: Watcher): LiveMachine {
    let machine = this.open.get(folder);
    if (!machine) {
      if (this.running >= this.max) throw new Full("All computers are in use.");
      machine = new LiveMachine(folder, recipe, limitMs, () => this.open.delete(folder));
      this.open.set(folder, machine);
    }
    machine.join(watcher);
    return machine;
  }

  /** Saves and switches off the computer that uses this disk, if there is one. */
  async stop(folder: string) {
    await this.open.get(folder)?.stop();
  }

  async stopAll() {
    await Promise.all([...this.open.values()].map((machine) => machine.stop()));
  }
}

export class LiveMachine {
  private readonly watchers = new Set<Watcher>();
  private readonly held = new Set<number>();
  private machine: Machine | null = null;
  private picture: Picture | null = null;
  private empty: Timer | undefined;
  private stopping = false;
  private end: number | null = null;
  private readonly finished: Promise<void>;

  constructor(private readonly folder: string, private readonly recipe: Recipe, private readonly limitMs: number, private readonly onGone: () => void) {
    this.finished = this.run();
  }

  /** A page that comes back later has less time than the first one had. */
  get leftMs() {
    return this.end === null ? this.limitMs : Math.max(0, Math.round(this.end - performance.now()));
  }

  join(watcher: Watcher) {
    clearTimeout(this.empty);
    this.watchers.add(watcher);
    this.showTo(watcher);
  }

  showTo(watcher: Watcher) {
    if (this.picture) watcher.picture(this.picture);
  }

  leave(watcher: Watcher) {
    this.watchers.delete(watcher);
    if (this.watchers.size > 0) return;
    // A key that was down when the page closed would otherwise stay down for ever.
    for (const key of this.held) this.hold(key, false);
    clearTimeout(this.empty);
    this.empty = setTimeout(() => void this.stop(), EMPTY_MS);
  }

  hold(key: number, down: boolean) {
    if (down) this.held.add(key);
    else this.held.delete(key);
    this.machine?.hold(key, down).catch(() => {});
  }

  press(step: KeyStep) {
    this.machine?.press(step).catch(() => {});
  }

  /** Saves, then switches the computer off. */
  async stop() {
    this.stopping = true;
    await this.finished;
  }

  private async run() {
    let ending: Ending = "stopped";
    try {
      const machine = await Machine.start({ config: this.recipe.config, ...(await readDisk(this.folder)), timeLimitMs: this.limitMs + 30_000 });
      this.machine = machine;
      // Questions the family should never have to see are answered while they watch.
      const launched = this.recipe.answers.length > 0 ? machine.launch(this.recipe.answers).catch(() => {}) : null;
      ending = await this.play(machine);
      await launched;
    } catch {
      ending = this.machine?.stopReason ?? (this.machine ? "could not save" : "could not start");
    } finally {
      clearTimeout(this.empty);
      await this.machine?.stop();
      this.onGone();
      for (const watcher of this.watchers) watcher.over(ending);
      this.watchers.clear();
    }
  }

  private async play(machine: Machine): Promise<Ending> {
    const end = (this.end = performance.now() + this.limitMs);
    let shown = "";
    let nextSave = performance.now() + SAVE_MS;
    for (;;) {
      const { phase, frame } = await machine.look();
      if (frame.hash !== shown) {
        shown = frame.hash;
        this.picture = { width: frame.width, height: frame.height, text: frame.text, png: frame.png };
        for (const watcher of this.watchers) watcher.picture(this.picture);
      }
      const now = performance.now();
      const ending: Ending | null = phase === "ended" ? "program ended" : this.stopping ? "stopped" : now >= end ? "time limit" : null;
      if (ending || now >= nextSave) {
        await this.save(machine);
        // Reading a big disk takes a while, so it gets a longer rest.
        nextSave = performance.now() + Math.max(SAVE_MS, 10 * (performance.now() - now));
      }
      if (ending) return ending;
      await Bun.sleep(FRAME_MS);
    }
  }

  private async save(machine: Machine) {
    const changes = await machine.changes("last");
    await writeChanges(this.folder, changes);
    if (changes.files.length + changes.deleted.length === 0) return;
    for (const watcher of this.watchers) watcher.saved();
  }
}
