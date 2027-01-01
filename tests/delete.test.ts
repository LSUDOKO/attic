import { afterEach, beforeEach, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RepairStore } from "../src/repair/store";
import { type Program, programFile } from "./programs";
import { connect, type Site, startSite } from "./site";

let site: Site;
beforeEach(async () => (site = await startSite()));
afterEach(() => site.close());

const remove = (id: string, headers: Record<string, string> = site.asOwner) => fetch(`${site.url}/api/repairs/${id}`, { method: "DELETE", headers });
const errorOf = async (response: Response) => (await response.json()).error as string;
const inside = (...path: string[]) => readdir(join(site.root, ...path)).catch(() => []);

async function bring(program: Program): Promise<string> {
  const form = new FormData();
  form.append(`${program}.COM`, new Blob([(await programFile(program)).contents as BlobPart]));
  return (await (await site.post("/api/disks", form)).json()).id;
}
async function start(disk: string, program: Program, title: string): Promise<string> {
  const response = await site.post("/api/repairs", { disk, program: `${program}.COM`, title, story: "[story]", savesNothing: true });
  expect(response.status).toBe(201);
  return (await response.json()).id;
}
async function repaired(disk: string, program: Program, title: string) {
  const id = await start(disk, program, title);
  await site.repairs.finished();
  const family = site.repairs.store.get(id)!.familyUrl!.split("/").at(-1)!;
  await Bun.write(join(site.root, "reports", `${id}.mp3`), "spoken");
  return { id, family };
}

test("everything about a repair goes, and nothing about another one", async () => {
  const [shop, other] = [await bring("LEDGER"), await bring("LEDGER")];
  const gone = await repaired(shop, "LEDGER", "The shop");
  const stays = await repaired(other, "LEDGER", "Another");
  expect((await site.get(`/api/family?name=${gone.family}`)).status).toBe(200);

  const answer = await remove(gone.id);
  expect(answer.status).toBe(200);
  expect(await answer.json()).toEqual({ kept: null });
  expect(site.repairs.store.get(gone.id)).toBeNull();
  expect(site.repairs.store.attempts(gone.id)).toEqual([]);
  expect((await site.get(`/api/repairs/${gone.id}`, site.asOwner)).status).toBe(404);
  const wrong = await site.get(`/api/family?name=${"x".repeat(32)}`);
  const link = await site.get(`/api/family?name=${gone.family}`);
  expect([link.status, await link.json()]).toEqual([wrong.status, await wrong.json()]);

  expect(await inside("family")).toEqual([stays.family]);
  expect(await inside("reports")).toEqual([`${stays.id}.mp3`]);
  expect(await inside("disks")).toEqual([other]);
  expect(site.repairs.store.attempts(stays.id).length).toBeGreaterThan(0);
  expect((await site.get(`/api/family?name=${stays.family}`)).status).toBe(200);
  expect((await remove(gone.id)).status).toBe(404);
  expect(site.failures).toEqual([]);
}, 120_000);

test("the originals stay for as long as another repair came from the same disk", async () => {
  const disk = await bring("LEDGER");
  const first = await repaired(disk, "LEDGER", "First");
  const second = await repaired(disk, "LEDGER", "Second");
  expect((await (await remove(first.id)).json()).kept).toContain("another repair");
  expect(await inside("disks", disk, "originals")).toEqual(["LEDGER.COM"]);
  expect((await (await remove(second.id)).json()).kept).toBeNull();
  expect(await inside("disks")).toEqual([]);
}, 120_000);

test("a stranger, another site and a running repair are refused", async () => {
  const id = await start(await bring("LEDGER"), "LEDGER", "The shop");
  const running = await remove(id);
  expect(running.status).toBe(409);
  expect(await errorOf(running)).toContain("Stop it first");
  await site.repairs.finished();
  expect((await remove(id, { origin: site.url })).status).toBe(401);
  expect((await remove(id, { ...site.asOwner, origin: "https://evil.example" })).status).toBe(403);
  expect((await remove(id, { "x-owner": "yes" })).status).toBe(403);
  expect(site.repairs.store.get(id)).not.toBeNull();
}, 120_000);

test("a repair that the shelf links to is refused", async () => {
  const { id, family } = await repaired(await bring("LEDGER"), "LEDGER", "The shop");
  await site.shelve("LEDGER");
  const { slug, ...about } = (await site.shelf.about("ledger"))!;
  await site.shelf.add(slug, { ...about, repairId: id }, join(site.root, "made", slug));
  const refused = await remove(id);
  expect(refused.status).toBe(409);
  expect(await errorOf(refused)).toBe("This repair is on the public shelf.");
  expect(await inside("family")).toEqual([family]);
}, 120_000);

test("a family computer that is open is switched off, and doesn't write its disk back", async () => {
  const { id, family } = await repaired(await bring("LEDGER"), "LEDGER", "The shop");
  const page = await connect(site, `family=${family}`, {});
  await page.shows("SHOP LEDGER");
  expect((await remove(id)).status).toBe(200);
  await page.closed;
  expect(page.seen.over).toBe("stopped");
  expect(site.live.running).toBe(0);
  expect(await inside("family")).toEqual([]);
}, 120_000);

test("when the family's copy can't be deleted, the repair stays, so the owner can try again", async () => {
  const { id, family } = await repaired(await bring("LEDGER"), "LEDGER", "The shop");
  const { forget } = site.workshop;
  site.workshop.forget = async () => {
    throw new Error("no answer");
  };
  expect((await remove(id)).status).toBe(500);
  expect((await site.get(`/api/family?name=${family}`)).status).toBe(200);
  site.workshop.forget = forget;
  expect((await remove(id)).status).toBe(200);
}, 120_000);

test("a log from before disks were written down still opens, and says so when a disk can't be found", async () => {
  const folder = await mkdtemp(join(tmpdir(), "attic-old-"));
  const path = join(folder, "attic.sqlite");
  const old = new Database(path, { create: true });
  old.run("CREATE TABLE repairs (id TEXT PRIMARY KEY, title TEXT NOT NULL, story TEXT NOT NULL, isPublic INTEGER NOT NULL, startedAt INTEGER NOT NULL, finishedAt INTEGER, verdict TEXT, stopped TEXT, setup TEXT, familyUrl TEXT)");
  old.run("INSERT INTO repairs (id, title, story, isPublic, startedAt, finishedAt) VALUES ('a', 'Old', '', 0, 1, 2)");
  old.close();
  for (const _ of ["first", "again"]) {
    const store = new RepairStore(path);
    expect(store.get("a")).toMatchObject({ title: "Old" });
    expect(store.diskOf("a")).toBeNull();
    store.close();
  }
  await rm(folder, { recursive: true, force: true });

  const { store } = site.repairs;
  const id = crypto.randomUUID();
  store.start({ id, title: "Old", story: "", isPublic: false });
  store.finish(id, null);
  expect((await (await remove(id)).json()).kept).toContain("doesn't know which disk");
});

test("the disk's name on the server is never sent out", async () => {
  const disk = await bring("LEDGER");
  const { id } = await repaired(disk, "LEDGER", "The shop");
  for (const path of ["/api/repairs", `/api/repairs/${id}`]) expect(await (await site.get(path, site.asOwner)).text()).not.toContain(disk);
}, 120_000);
