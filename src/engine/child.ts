/** One DOS computer in its own process, so a stuck one can be killed. Only machine.ts starts this. */
import "emulators";
import type { CommandInterface, Emulators } from "emulators";
import { dirname } from "node:path";
import { DPMI_PROGRAM, ENDED, HALT_PROGRAM, HELPER_FOLDER, SHELLS, STARTED, USER_FOLDER, WATCH_PROGRAM } from "./config";
import type { DiskFile } from "../types";
import type { Stroke } from "./keys";
import { encodePng } from "./png";
import { readText } from "./screen";

export type Frame = { text: string | null; width: number; height: number; png: Uint8Array; hash: string };
export type DiskChanges = { files: DiskFile[]; folders: string[]; deleted: string[] };
export type Phase = "booting" | "running" | "ended";

export type Calls = {
  start(input: { conf: string; files: DiskFile[] }): void;
  look(input: { unlessHash?: string }): { phase: Phase; shells: number; frame: Frame | null };
  press(input: { strokes: Stroke[] }): void;
  hold(input: { key: number; down: boolean }): void;
  changes(input: { since: "start" | "last" }): DiskChanges;
};
export type Request = { [K in keyof Calls]: { id: number; call: K; input: Parameters<Calls[K]>[0] } }[keyof Calls];
export type Reply = { id: number; result?: unknown; error?: string };

// `emulators` calls `new ImageData(...)`, which Bun does not provide.
class BunImageData {
  constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
}
const globals = globalThis as unknown as { ImageData?: unknown; emulators: Emulators };
globals.ImageData ??= BunImageData;
// Must be a file path. The library reads its .wasm files from disk, and a URL fails with ENOENT.
globals.emulators.pathPrefix = `${dirname(Bun.resolveSync("emulators", import.meta.dir))}/`;

// Programs that look at the keyboard now and then miss anything shorter.
const KEY_DOWN_MS = 40;
const KEY_GAP_MS = 40;

let ci: CommandInterface;
let atStart = new Map<string, string>();
let atLast = new Map<string, string>();

/** CWSDPMI keeps memory here while a program runs. It is nothing that the program saved. */
const SWAP_FILE = "CWSDPMI.SWP";

const digest = (data: Uint8Array) => Bun.hash(data).toString(36);
const exists = async (name: string) => (await readFile(`${HELPER_FOLDER}/${name}`)) !== null;

/** Null when the file isn't there. After a failed read, `emulators` would refuse that path for ever, so forget the attempt. */
async function readFile(path: string): Promise<Uint8Array | null> {
  try {
    return await ci.fsReadFile(path);
  } catch {
    delete (ci as unknown as { fsGetFilePromise: Record<string, unknown> }).fsGetFilePromise[path];
    return null;
  }
}

const calls: { [K in keyof Calls]: (input: Parameters<Calls[K]>[0]) => Promise<ReturnType<Calls[K]>> } = {
  async start({ conf, files }) {
    ci = await globals.emulators.dosboxNode([
      { dosboxConf: conf, jsdosConf: { version: "8" } },
      { path: `${HELPER_FOLDER}/HALT.COM`, contents: HALT_PROGRAM },
      { path: `${HELPER_FOLDER}/WATCH.COM`, contents: WATCH_PROGRAM },
      { path: `${HELPER_FOLDER}/CWSDPMI.EXE`, contents: DPMI_PROGRAM },
      ...files.map((file) => ({ path: `${USER_FOLDER}/${file.path}`, contents: file.contents })),
    ]);
    atStart = new Map(files.filter((file) => file.path !== SWAP_FILE).map((file) => [file.path, digest(file.contents)]));
    atLast = new Map(atStart);
    // `screenshot()` throws until the first frame is drawn. The parent's boot limit ends this wait if none comes.
    while (!(await ci.screenshot().catch(() => null))) await Bun.sleep(10);
  },

  async look({ unlessHash }) {
    const phase = (await exists(ENDED)) ? "ended" : (await exists(STARTED)) ? "running" : "booting";
    const shells = (await readFile(`${HELPER_FOLDER}/${SHELLS}`))?.length ?? 0;
    const picture = await ci.screenshot();
    const hash = digest(new Uint8Array(picture.data.buffer, picture.data.byteOffset, picture.data.byteLength)) + picture.width;
    if (hash === unlessHash) return { phase, shells, frame: null };
    const { width, height } = picture;
    return { phase, shells, frame: { text: readText(picture), width, height, png: encodePng(picture), hash } };
  },

  async press({ strokes }) {
    for (const stroke of strokes) {
      for (const key of stroke) ci.sendKeyEvent(key, true);
      await Bun.sleep(KEY_DOWN_MS);
      for (const key of stroke.toReversed()) ci.sendKeyEvent(key, false);
      await Bun.sleep(KEY_GAP_MS);
    }
  },

  async hold({ key, down }) {
    ci.sendKeyEvent(key, down);
  },

  async changes({ since }) {
    const before = since === "start" ? atStart : atLast;
    const now = new Map<string, string>();
    const files: DiskFile[] = [];
    const folders: string[] = [];
    type Node = { name: string; nodes: Node[] | null };
    const visit = async (nodes: Node[], parent: string) => {
      for (const node of nodes) {
        const path = parent + node.name;
        if (path === SWAP_FILE) continue;
        if (node.nodes) {
          folders.push(path);
          await visit(node.nodes, `${path}/`);
          continue;
        }
        const contents = await readFile(`${USER_FOLDER}/${path}`);
        if (!contents) {
          // It is there but can't be read right now. Calling it deleted would remove the family's copy.
          if (before.has(path)) now.set(path, before.get(path)!);
          continue;
        }
        now.set(path, digest(contents));
        if (before.get(path) !== now.get(path)) files.push({ path, contents });
      }
    };
    const root = (await ci.fsTree()) as Node;
    await visit(root.nodes?.find((node) => node.name === USER_FOLDER)?.nodes ?? [], "");
    atLast = now;
    return { files, folders, deleted: [...before.keys()].filter((path) => !now.has(path)) };
  },
};

// `emulators` can't read one file twice at the same time, so anything that reads the disk waits its turn.
let diskTurn: Promise<unknown> = Promise.resolve();
function run(request: Request): Promise<unknown> {
  const work = (): Promise<unknown> => calls[request.call](request.input as never);
  if (request.call === "press" || request.call === "hold") return work();
  return (diskTurn = diskTurn.then(work, work));
}

process.on("message", async (request: Request) => {
  let reply: Reply;
  try {
    reply = { id: request.id, result: await run(request) };
  } catch (error) {
    reply = { id: request.id, error: error instanceof Error ? error.message : JSON.stringify(error) };
  }
  process.send!(reply);
});
process.on("disconnect", () => process.exit(0));
