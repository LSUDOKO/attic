import { type Answer, type DiskFile, type KeyStep, MachineConfig, type ScreenShot } from "../types";
import type { Calls, DiskChanges, Frame, Phase, Reply, Request } from "./child";
import { dosboxConf } from "./config";
import { strokesFor } from "./keys";
import { combined } from "./screen";

export type { DiskChanges, Frame, Phase } from "./child";
/** Why a machine is gone: we stopped it, its time ran out, it stopped answering, or it crashed. */
export type StopReason = "stopped" | "time limit" | "not answering" | "crashed";

export type MachineOptions = {
  config: MachineConfig;
  files: DiskFile[];
  /** Folders to create even when they hold no files. */
  folders?: string[];
  timeLimitMs: number;
};

const CALL_LIMIT_MS = 10_000;
const BOOT_LIMIT_MS = 20_000;
const POLL_MS = 50;
const SETTLED_MS = 600;
// Some programs work for a while before they draw anything.
const BLANK_MS = 5_000;
const LAST_WORDS_MS = 1_000;
// Longer than a cursor stays on.
const BLINK_MS = 500;
// A real prompt waits below everything else. File managers draw one too, with a line of keys under it.
const PROMPT = /^[A-Z]:\\[^<>|"\n]*>[^\n]*\s*(?![^])/m;

export class MachineGone extends Error {
  constructor(readonly reason: StopReason) {
    super(`The machine is gone: ${reason}`);
  }
}

/** One DOS computer, running in its own process with a hard time limit. */
export class Machine {
  private readonly startedAt = performance.now();
  private readonly waiting = new Map<number, { done(value: unknown): void; fail(error: Error): void }>();
  private readonly process: Bun.Subprocess;
  private readonly deadline: Timer;
  private lastId = 0;
  private lastFrame: Frame | null = null;
  private reason: StopReason | null = null;
  private shells = 0;
  private shellsBeforeKeys: number | null = null;
  /** A DOS prompt was on the screen at any moment that we looked. */
  promptSeen = false;
  readonly gone: Promise<StopReason>;

  private constructor(timeLimitMs: number) {
    this.process = Bun.spawn([process.execPath, new URL("./child.ts", import.meta.url).pathname], {
      // The child runs unknown old programs, so it gets none of our settings or keys.
      env: { PATH: process.env.PATH ?? "" },
      stdio: ["ignore", "ignore", "ignore"],
      serialization: "advanced",
      ipc: (reply: Reply) => {
        const caller = this.waiting.get(reply.id);
        this.waiting.delete(reply.id);
        if (reply.error === undefined) caller?.done(reply.result);
        else caller?.fail(new Error(reply.error));
      },
    });
    this.deadline = setTimeout(() => this.end("time limit"), timeLimitMs);
    this.gone = this.process.exited.then(() => {
      this.end("crashed");
      return this.reason!;
    });
  }

  /** Starts a computer with `files` on drive C and waits until its program begins. */
  static async start({ config, files, folders, timeLimitMs }: MachineOptions): Promise<Machine> {
    const conf = dosboxConf(MachineConfig.parse(config), folders);
    const machine = new Machine(timeLimitMs);
    try {
      await machine.call("start", { conf, files }, BOOT_LIMIT_MS);
      await machine.until(BOOT_LIMIT_MS, ({ phase }) => phase !== "booting");
      return machine;
    } catch (error) {
      machine.end("not answering");
      throw error;
    }
  }

  get pid() {
    return this.process.pid;
  }

  get stopReason() {
    return this.reason;
  }

  async look(): Promise<{ phase: Phase; frame: Frame }> {
    const { phase, shells, frame } = await this.call("look", { unlessHash: this.lastFrame?.hash });
    this.shells = shells;
    if (frame) {
      this.lastFrame = frame;
      this.promptSeen ||= PROMPT.test(frame.text ?? "");
    }
    return { phase, frame: this.lastFrame! };
  }

  /** The screen in a form that can be stored. A letter under the cursor is read when the cursor blinks off, which `everyLetter` always waits for. */
  async shot(everyLetter = false): Promise<ScreenShot> {
    let { text, width, height, png } = (await this.look()).frame;
    await this.until(BLINK_MS, ({ frame }) => {
      const both = text === null || frame.text === null ? null : combined(text, frame.text, everyLetter ? 1 : 0);
      text = both ?? text;
      return both === null || (!everyLetter && !both.includes("\ufffd"));
    });
    return { text, width, height, png: Buffer.from(png).toString("base64"), at: Math.round(performance.now() - this.startedAt) };
  }

  /** Whether the program started COMMAND.COM since our first key. Many programs do it once at start-up, to clear the screen. */
  async openedDos(): Promise<boolean> {
    await this.look();
    return this.shellsBeforeKeys !== null && this.shells > this.shellsBeforeKeys;
  }

  async text(): Promise<string | null> {
    return (await this.look()).frame.text;
  }

  /** Waits until the text appears. Returns false when it doesn't, or when the program ends first. */
  async waitForText(wanted: string, timeoutMs = 5_000): Promise<boolean> {
    const has = (frame: Frame) => frame.text?.includes(wanted) ?? false;
    const { phase, frame } = await this.until(timeoutMs, ({ phase, frame }) => has(frame) || phase === "ended");
    if (phase !== "ended" || has(frame)) return has(frame);
    // The screen is drawn a moment after the program wrote its last words.
    return has((await this.settle(LAST_WORDS_MS)).frame);
  }

  /** Waits until the screen has stopped changing, or the time is up. */
  async settle(timeoutMs = 5_000, quietMs = SETTLED_MS): Promise<{ phase: Phase; frame: Frame; settled: boolean }> {
    // Text is compared rather than pixels, so a blinking cursor doesn't count as a change.
    let last: string | null = null;
    let since = performance.now();
    let settled = false;
    const end = await this.until(timeoutMs, ({ frame }) => {
      const now = performance.now();
      const seen = frame.text ?? frame.hash;
      const same = last === null ? null : combined(last, seen);
      last = same ?? seen;
      if (same === null) since = now;
      return (settled = now - since >= quietMs);
    });
    return { ...end, settled };
  }

  /** Does one step. Returns false only when a `waitFor` never came true. */
  async press(step: KeyStep): Promise<boolean> {
    if (step.type === "waitFor") return this.waitForText(step.text);
    this.shellsBeforeKeys ??= this.shells;
    const strokes = strokesFor(step);
    await this.call("press", { strokes }, CALL_LIMIT_MS + strokes.length * 150);
    return true;
  }

  /** Waits for the program's first steady screen, answering the questions we know on the way. */
  async launch(answers: Answer[], timeoutMs = 8_000): Promise<{ phase: Phase; settled: boolean }> {
    const open = [...answers];
    const began = performance.now();
    const end = began + timeoutMs;
    for (;;) {
      const state = await this.settle(Math.max(0, end - performance.now()));
      if (state.frame.text?.trim() === "" && state.phase !== "ended" && performance.now() - began < BLANK_MS) continue;
      const next = open.findIndex((answer) => state.frame.text?.includes(answer.whenScreenHas));
      if (next < 0 || state.phase === "ended") return { phase: state.phase, settled: state.settled };
      for (const key of open.splice(next, 1)[0]!.keys) await this.press(key);
    }
  }

  hold(key: number, down: boolean): Promise<void> {
    return this.call("hold", { key, down });
  }

  changes(since: "start" | "last"): Promise<DiskChanges> {
    return this.call("changes", { since }, CALL_LIMIT_MS);
  }

  async stop(): Promise<void> {
    this.end("stopped");
    await this.process.exited;
  }

  private async until(timeoutMs: number, ready: (now: { phase: Phase; frame: Frame }) => boolean) {
    const deadline = performance.now() + timeoutMs;
    for (;;) {
      const now = await this.look();
      if (ready(now) || performance.now() >= deadline) return now;
      await Bun.sleep(POLL_MS);
    }
  }

  private call<K extends keyof Calls>(name: K, input: Parameters<Calls[K]>[0], limitMs = CALL_LIMIT_MS): Promise<ReturnType<Calls[K]>> {
    if (this.reason) return Promise.reject(new MachineGone(this.reason));
    const id = ++this.lastId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.end("not answering"), limitMs);
      const settle = <T>(finish: (value: T) => void) => (value: T) => {
        clearTimeout(timer);
        finish(value);
      };
      this.waiting.set(id, { done: settle(resolve as (value: unknown) => void), fail: settle(reject) });
      this.process.send({ id, call: name, input } as Request);
    });
  }

  /** The first reason wins. A stuck process ignores polite signals, so it is always killed. */
  private end(reason: StopReason) {
    if (this.reason) return;
    this.reason = reason;
    clearTimeout(this.deadline);
    this.process.kill("SIGKILL");
    for (const { fail } of this.waiting.values()) fail(new MachineGone(reason));
    this.waiting.clear();
  }
}
