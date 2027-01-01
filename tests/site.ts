import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeChanges } from "../src/engine/disk";
import { type AppOptions, startApp } from "../src/server/app";
import { readSettings } from "../src/server/settings";
import { DEFAULT_CONFIG } from "../src/types";
import { localWorkshop } from "../src/workshop/local";
import { type Program, programFile } from "./programs";

/** A whole site in a folder of its own, on a free port. `x-owner: yes` stands in for being signed in. */
export async function startSite(env: Record<string, string> = {}, options: Partial<AppOptions> = {}) {
  const root = await mkdtemp(join(tmpdir(), "attic-site-"));
  const failures: unknown[] = [];
  const workshop = localWorkshop(root);
  const app = await startApp({
    settings: readSettings({ PORT: "0", ATTIC_DATA: root, ...env }),
    workshop,
    isOwner: async (request) => request.headers.get("x-owner") === "yes",
    onFailure: (error) => failures.push(error),
    ...options,
  });
  const url = `http://localhost:${app.server.port}`;
  const asOwner = { "x-owner": "yes", origin: url };
  return {
    ...app, root, url, failures, asOwner, workshop,
    get: (path: string, headers: Record<string, string> = {}) => fetch(url + path, { headers }),
    post: (path: string, body: unknown, headers: Record<string, string> = asOwner) =>
      fetch(url + path, { method: "POST", headers, body: body instanceof FormData ? body : JSON.stringify(body) }),
    /** Puts one of our own test programs on the shelf without repairing it first. */
    async shelve(program: Program, slug = program.toLowerCase(), repairId: string | null = null) {
      const machine = join(root, "made", slug);
      await writeChanges(join(machine, "disk"), { files: [await programFile(program)], folders: [], deleted: [] });
      const config = { ...DEFAULT_CONFIG, command: `${program}.COM` };
      await Bun.write(join(machine, "recipe.json"), JSON.stringify({ title: program, config, answers: [] }));
      await app.shelf.add(slug, {
        title: program, what: "One of our test programs.", author: "The Attic authors", year: "2026", licence: "GPL-2.0-only", source: "tests/programs/shop.asm",
        hint: "Press 1 to add a record.", verdict: "remembers", repairId, screen: null,
      }, machine);
    },
    async close() {
      await app.stop();
      await rm(root, { recursive: true, force: true });
    },
  };
}
export type Site = Awaited<ReturnType<typeof startSite>>;

export async function visitorCookie(site: Site): Promise<string> {
  return (await site.get("/api/settings")).headers.get("set-cookie")!.split(";")[0]!;
}

/** A page that is connected to a live machine. */
export async function connect(site: Site, query: string, headers: Record<string, string>) {
  const socket = new WebSocket(`${site.url.replace("http", "ws")}/api/live?${query}`, { headers: { origin: site.url, ...headers } } as never);
  socket.binaryType = "arraybuffer";
  const seen = { text: "", pictures: 0, bytes: 0, saved: 0, over: null as string | null };
  let wake = () => {};
  socket.onmessage = ({ data }) => {
    if (typeof data !== "string") seen.bytes += (data as ArrayBuffer).byteLength;
    else {
      const message = JSON.parse(data);
      if (message.type === "picture") [seen.text, seen.pictures] = [message.text ?? "", seen.pictures + 1];
      if (message.type === "saved") seen.saved++;
      if (message.type === "over") seen.over = message.reason;
    }
    wake();
  };
  const closed = new Promise<number>((resolve) => (socket.onclose = ({ code }) => (wake(), resolve(code))));
  const until = async (what: string, ready: () => boolean, ms = 10_000) => {
    const end = performance.now() + ms;
    while (!ready()) {
      const left = end - performance.now();
      if (left <= 0) throw new Error(`Waited too long for ${what}. The screen was:\n${seen.text}`);
      await Promise.race([new Promise<void>((resolve) => (wake = resolve)), Bun.sleep(left)]);
    }
  };
  return {
    socket, seen, closed, until,
    shows: (text: string) => until(`"${text}"`, () => seen.text.includes(text)),
    send: (message: object | string) => socket.send(typeof message === "string" ? message : JSON.stringify(message)),
    close: () => (socket.close(), closed),
  };
}
