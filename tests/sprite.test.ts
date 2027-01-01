import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmod, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { repair } from "../src/repair/loop";
import { startApp } from "../src/server/app";
import { readSettings } from "../src/server/settings";
import { DEFAULT_CONFIG } from "../src/types";
import { localWorkshop } from "../src/workshop/local";
import { spriteWorkshop } from "../src/workshop/sprite";
import { type Control, spriteEnv } from "../src/workshop/sprite-env";
import { API_VERSION } from "../src/workshop/sprites-api";
import { LEDGER_PLAN } from "./judging";
import { programFile } from "./programs";

/** A Bench that really runs, and a stand-in for the Sprites API that answers in the shapes of its published description. */
let root: string;
let bench: Awaited<ReturnType<typeof startApp>>;
let calls: { route: string; body: any; headers: Record<string, string> }[];
let odd: Record<string, () => Response>;
let boots: number;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "attic-sprite-"));
  bench = await startApp({ settings: readSettings({ ATTIC_ROLE: "bench", PORT: "0", ATTIC_DATA: root }), workshop: localWorkshop(root), isOwner: async () => false });
  [calls, odd, boots] = [[], {}, 0];
  controlled.length = 0;
});
afterEach(async () => {
  await bench.stop();
  await rm(root, { recursive: true, force: true });
});

const events = (...lines: object[]) => new Response(lines.map((line) => JSON.stringify(line)).join("\n") + "\n", { headers: { "content-type": "application/x-ndjson" } });
/** What a real restore does to the disk, done with a copy. */
const disks = () => localWorkshop(root);
const saved = new Map<string, string>();

async function send(url: string, init: RequestInit): Promise<Response> {
  if (url.startsWith("http://bench--attic-bench.sprite.internal/bench/boot")) return Response.json({ boot: `boot-${boots}` });
  if (url.startsWith("http://bench--attic-bench.sprite.internal")) return fetch(url.replace("http://bench--attic-bench.sprite.internal", `http://localhost:${bench.server.port}`), init);
  const route = `${init.method} ${new URL(url).pathname.replace("/v1/gateway/custom/c1", "")}`;
  const body = init.body ? JSON.parse(init.body as string) : null;
  calls.push({ route, body, headers: init.headers as Record<string, string> });
  const once = odd[route];
  if (once) {
    delete odd[route];
    return once();
  }
  if (route.endsWith("/fork")) return events({ type: "fork", sprite_name: body.new_sprite_name });
  if (route === "GET /v1/sprites/attic-bench/services/bench") return Response.json({ data: { process: { argv: ["bun", "src/main.ts"], cwd: "/home/sprite/attic", env: { ATTIC_ROLE: "bench", ATTIC_DATA: "/data" } } } }, { headers: { "content-type": "application/json" } });
  if (init.method === "DELETE") return new Response(null, { status: 204 });
  if (init.method === "GET") return Response.json({ name: "x", url: "https://attic-family-ab12.sprites.app" });
  return Response.json({});
}
const controlled: string[] = [];
const control: Control = async (what, sprite, id) => {
  controlled.push(`${what} ${sprite}`);
  if (what === "checkpoint") return void saved.set(id, await disks().checkpoint(id));
  await disks().restore(saved.get(id)!);
  boots++;
};
const workshop = (more = {}) => spriteWorkshop({ control, api: "http://sprite.internal/v1/gateway/custom/c1/", benchUrl: "http://bench--attic-bench.sprite.internal/", bench: "attic-bench", send, pollMs: 5, startMs: 2_000, ...more });

test("a whole repair works across two Sprites, with real restores in between", async () => {
  const shop = workshop();
  await shop.load([await programFile("FOLDER")]);
  const { verdict, attempts, stopped } = await repair({ workshop: shop, config: { ...DEFAULT_CONFIG, command: "FOLDER.COM" }, programs: ["FOLDER.COM"], files: ["FOLDER.COM"], plan: LEDGER_PLAN });
  expect(stopped).toBe("remembers");
  expect(verdict).toBe("remembers");
  expect(attempts).toHaveLength(2);
  expect(controlled.filter((each) => each === "restore attic-bench").length).toBeGreaterThanOrEqual(4);
  // No call to the Sprites API, so there is no token to lose.
  expect(calls).toEqual([]);
}, 120_000);

test("the family gets a fork that the Desk can't reach, with a secret link", async () => {
  const shop = workshop();
  await shop.load([await programFile("LEDGER")]);
  const name = `ledger-${crypto.randomUUID().replaceAll("-", "")}`;
  const { url } = await shop.handOver(name, { title: "Ledger", config: { ...DEFAULT_CONFIG, command: "LEDGER.COM" }, answers: [] });
  expect(url).toBe(`https://attic-family-ab12.sprites.app/family/${name}`);
  const routes = calls.map(({ route }) => route.replace(/attic-family-\w+/, "FAMILY"));
  expect(routes).toEqual([
    "POST /v1/sprites/attic-bench/fork", "PUT /v1/sprites/FAMILY", "GET /v1/sprites/attic-bench/services/bench",
    "DELETE /v1/sprites/FAMILY/services/bench", "PUT /v1/sprites/FAMILY/services/http", "PUT /v1/sprites/FAMILY", "GET /v1/sprites/FAMILY",
  ]);
  expect(calls[1]!.body).toEqual({ labels: ["family"] });
  for (const { headers } of calls) expect(headers["sprites-api-version"]).toBe(API_VERSION);
  expect(calls[4]!.body.process).toMatchObject({ argv: ["bun", "src/main.ts"], env: { ATTIC_ROLE: "family", NODE_ENV: "production", ATTIC_DATA: "/data" } });
  expect(await Bun.file(join(root, "family", name, "recipe.json")).exists()).toBe(true);
});

test("deleting a family's computer deletes that Sprite and no other", async () => {
  const name = `ledger-${"0123456789abcdef".repeat(2)}`;
  const route = "DELETE /v1/sprites/attic-family-456789abcdef";
  await workshop().forget(name);
  expect(calls.map((call) => call.route)).toEqual([route]);
  // Already gone is fine. Any other failure is not.
  odd[route] = () => new Response("{}", { status: 404 });
  await workshop().forget(name);
  odd[route] = () => new Response("{}", { status: 500 });
  await expect(workshop().forget(name)).rejects.toThrow("answered 500");
  await expect(workshop().forget("")).rejects.toThrow("Not a family name");
});

test("a fork holds one family only, never the one before", async () => {
  const shop = workshop();
  const recipe = { title: "Ledger", config: { ...DEFAULT_CONFIG, command: "LEDGER.COM" }, answers: [] };
  const [first, second] = [`first-${"a".repeat(32)}`, `second-${"b".repeat(32)}`];
  await shop.load([await programFile("LEDGER")]);
  await shop.handOver(first, recipe);
  await shop.load([await programFile("LEDGER")]);
  expect(await readdir(join(root, "family")).catch(() => [])).toEqual([]);
  await shop.handOver(first, recipe);
  await shop.handOver(second, recipe);
  expect(await readdir(join(root, "family"))).toEqual([second]);
});

/** Stands in for Fly.io's command, with the words that the real one used on January 1, 2027. */
async function command(script: string) {
  const path = join(root, `sprite-env-${crypto.randomUUID()}`);
  await Bun.write(path, `#!/bin/sh\n${script}\n`);
  await chmod(path, 0o755);
  return path;
}

test("a full minute is waited for, and what Fly.io refuses is a failure with its number only", async () => {
  const asked = join(root, "asked");
  const busy = await command(`echo "$@" >> ${asked}; [ $(wc -l < ${asked}) -ge 3 ] && exit 0; echo 'sprite-env: bridge request failed status=429 body={}' >&2; exit 1`);
  await spriteEnv({ command: busy, waitMs: 1 })("checkpoint", "attic-bench", "a1");
  expect(await Bun.file(asked).text()).toBe("sprite checkpoint attic-bench a1\n".repeat(3));
  const refuses = await command(`echo 'sprite-env: bridge request failed status=404 body={"error":{"code":"checkpoint_not_found","message":"LEDGER.DAT"}}' >&2; exit 1`);
  expect(spriteEnv({ command: refuses })("restore", "attic-bench", "a1")).rejects.toThrow(/^restore of SPRITE answered 404$/);
});

test("without the Sprites API there is no family Sprite, and the repairs still work", async () => {
  const shop = workshop({ api: undefined });
  expect(shop.canHandOver).toBe(false);
  await expect(shop.handOver("x", { title: "x", config: { ...DEFAULT_CONFIG, command: "X.COM" }, answers: [] })).rejects.toThrow("no Sprites API");
  await shop.load([await programFile("LEDGER")]);
  await shop.restore(await shop.checkpoint("clean"));
  expect(calls).toEqual([]);
});

test("a Bench that never comes back stops the repair instead of testing the old disk", async () => {
  const shop = workshop({ startMs: 60, control: async () => {} });
  await shop.load([await programFile("LEDGER")]);
  expect(shop.restore("v1")).rejects.toThrow("did not come back");
});

test("the Bench has no pages and no owner, and refuses what it can't read", async () => {
  const at = `http://localhost:${bench.server.port}`;
  for (const path of ["/", "/api/settings", "/api/shelf", "/api/repairs", "/api/live?shelf=x"]) expect((await fetch(at + path)).status, path).toBe(404);
  expect((await fetch(`${at}/bench/run`, { method: "POST", body: "{}" })).status).toBe(400);
  expect((await fetch(`${at}/bench/change`, { method: "POST", body: JSON.stringify([{ kind: "makeFolder", path: "../X" }]) })).status).toBe(400);
  const desk = await startApp({ settings: readSettings({ PORT: "0", ATTIC_DATA: join(root, "other") }), workshop: localWorkshop(join(root, "other")), isOwner: async () => true });
  expect((await fetch(`http://localhost:${desk.server.port}/bench/boot`)).status).toBe(404);
  await desk.stop();
});
