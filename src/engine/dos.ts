import "emulators";
import type { CommandInterface, Emulators } from "emulators";
import { dirname } from "node:path";
import { GLYPH_PROGRAM, learnGlyphs, readText, type Glyphs, type Picture } from "./screen";

// `emulators` calls `new ImageData(...)`, which Bun does not provide.
class BunImageData {
  constructor(
    readonly data: Uint8ClampedArray,
    readonly width: number,
    readonly height: number,
  ) {}
}
const globals = globalThis as unknown as { ImageData?: unknown; emulators: Emulators };
globals.ImageData ??= BunImageData;

const emulators = globals.emulators;
// Must be a file path. The library reads its .wasm files from disk, and a URL fails with ENOENT.
emulators.pathPrefix = `${dirname(Bun.resolveSync("emulators", import.meta.dir))}/`;

const ENTER = 257;
const LEFT_SHIFT = 340;
const KEY_GAP_MS = 45;
const POLL_MS = 60;

const PLAIN_KEYS = " ',-./0123456789;=[\\]`";
const SHIFTED: Record<string, string> = {
  "!": "1", "@": "2", "#": "3", $: "4", "%": "5", "^": "6", "&": "7", "*": "8", "(": "9", ")": "0",
  _: "-", "+": "=", "{": "[", "}": "]", "|": "\\", ":": ";", '"': "'", "<": ",", ">": ".", "?": "/", "~": "`",
};

export type DosFile = { path: string; contents: Uint8Array };

export class DosMachine {
  private constructor(
    private readonly ci: CommandInterface,
    private readonly glyphs: Glyphs,
  ) {}

  /** Starts a DOS computer with `files` on drive C and waits for the prompt. */
  static async start(files: DosFile[], cycles = 3000): Promise<DosMachine> {
    const dosboxConf = `[cpu]\ncycles=${cycles}\n[autoexec]\nmount c .\nc:\nGLYPHS.COM\n`;
    const ci = await emulators.dosboxNode([
      { dosboxConf, jsdosConf: { version: "8" } },
      { path: "GLYPHS.COM", contents: GLYPH_PROGRAM },
      ...files,
    ]);
    const glyphs = await until("the character table", 10_000, async () => learnGlyphs(await ci.screenshot()));
    const machine = new DosMachine(ci, glyphs);
    ci.simulateKeyPress(ENTER);
    await machine.waitForText("C:\\>");
    return machine;
  }

  picture(): Promise<Picture> {
    return this.ci.screenshot();
  }

  /** The exact text on screen, or null when the program is not using the standard text screen. */
  async text(): Promise<string | null> {
    return readText(await this.picture(), this.glyphs);
  }

  waitForText(wanted: string, timeoutMs = 5_000): Promise<string> {
    return until(`"${wanted}" on screen`, timeoutMs, async () => {
      const text = await this.text();
      return text?.includes(wanted) ? text : null;
    });
  }

  async type(text: string): Promise<void> {
    for (const char of text) {
      const [key, shift] = keyFor(char);
      if (shift) this.ci.sendKeyEvent(LEFT_SHIFT, true);
      this.ci.sendKeyEvent(key, true);
      this.ci.sendKeyEvent(key, false);
      if (shift) this.ci.sendKeyEvent(LEFT_SHIFT, false);
      await Bun.sleep(KEY_GAP_MS);
    }
  }

  async enter(): Promise<void> {
    this.ci.simulateKeyPress(ENTER);
    await Bun.sleep(KEY_GAP_MS);
  }

  readFile(path: string): Promise<Uint8Array> {
    return this.ci.fsReadFile(path);
  }

  stop(): Promise<void> {
    return this.ci.exit();
  }
}

function keyFor(char: string): [key: number, shift: boolean] {
  if (/^[a-z]$/.test(char)) return [char.toUpperCase().charCodeAt(0), false];
  if (/^[A-Z]$/.test(char)) return [char.charCodeAt(0), true];
  if (PLAIN_KEYS.includes(char)) return [char.charCodeAt(0), false];
  const base = SHIFTED[char];
  if (base) return [base.charCodeAt(0), true];
  throw new Error(`No DOS key for ${JSON.stringify(char)}`);
}

async function until<T>(what: string, timeoutMs: number, read: () => Promise<T | null>): Promise<T> {
  const deadline = performance.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (value !== null) return value;
    if (performance.now() > deadline) throw new Error(`Timed out after ${timeoutMs} ms waiting for ${what}`);
    await Bun.sleep(POLL_MS);
  }
}
