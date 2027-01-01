import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { readDisk } from "../src/engine/disk";
import { MENDED_DISK, README, SETTINGS } from "../src/export/readme";
import { writeZip } from "../src/export/zip";
import { intake } from "../src/intake";
import { DEFAULT_CONFIG } from "../src/types";
import { type Cloud, standIn, table } from "./cloud";
import { programFile } from "./programs";
import { type Site, startSite } from "./site";

let site: Site | undefined;
afterEach(async () => {
  await site?.close();
  site = undefined;
});

const NOTE = "attic-note.json";
const zip = (...files: { path: string; contents: Uint8Array }[]) => writeZip({ files, folders: [] });
/** One of our own free programs. It won't start without its data folder. */
const FREE = zip(await programFile("FOLDER"));
/** What a family might have: the same program, with their own table next to it. */
const PRIVATE = zip(await programFile("FOLDER"), { path: "CUST.DBF", contents: table() });

type Shown = { title: string; files: number; verdict: string | null; attempts: number; repairId: string | null; writtenBack: string[]; originalsUnchanged: boolean | null; from?: string; folder?: string | null; problem?: string | null; isPublic?: boolean };
type Round = { id: string; startedAt: number; tookMs: number; waiting: number; problem: string | null; privateDisks: number; disks: Shown[] };

async function open(cloud: Cloud, env = {}) {
  site = await startSite(env, { box: cloud.box });
  const here = site;
  return {
    site: here,
    round: async () => ((await (await here.post("/api/box/round", {})).json()) as { done: Round }).done,
    list: async (headers = {}) => (await (await here.get("/api/box/rounds", headers)).json()) as { running: boolean; folder?: string; rounds: Round[] },
  };
}
const inFolder = (cloud: Cloud, folder: string) => [...cloud.files.keys()].filter((path) => path.startsWith(`${folder}/`)).map((path) => path.slice(folder.length + 1)).sort();

test("a zip in the folder comes back mended, with a report, and a second round does nothing", async () => {
  const cloud = standIn();
  cloud.drop("Attic/Aunt Asha.zip", FREE);
  cloud.drop("Attic/holiday.jpg", "not a disk");
  const { site, round, list } = await open(cloud);
  const done = await round();
  const disk = done.disks[0]!;
  expect(done).toMatchObject({ waiting: 0, problem: null, privateDisks: 0 });
  expect(disk).toMatchObject({
    from: "Aunt Asha.zip", folder: "Aunt Asha - mended", title: "Shop Ledger", files: 1, verdict: "remembers", isPublic: true, originalsUnchanged: true, problem: null,
    writtenBack: [README, MENDED_DISK, SETTINGS, NOTE],
  });
  const result = "Attic/Aunt Asha - mended";
  expect(inFolder(cloud, result)).toEqual([...disk.writtenBack].sort());

  const attempts = site.repairs.store.attempts(disk.repairId!);
  expect(disk.attempts).toBe(attempts.length);
  const report = cloud.files.get(`${result}/${README}`)!;
  for (const { token } of attempts.at(-1)!.proof!.rounds) expect(report).toContain(`showed ${token} again`);
  expect(report).toContain("It works, and it remembers.");
  expect(report).toContain("1. Started it as it is.");
  expect(report).toContain("Made the folder C:\\SHOP\\DATA.");
  expect(report).toContain("exactly as you left it");

  // The zip is the disk that the last proof ran on, before its test words.
  const bench = await readDisk(join(site.root, "bench", "disk"));
  expect(bench).toEqual({ files: [await programFile("FOLDER")], folders: ["SHOP", "SHOP/DATA"] });
  const work = await mkdtemp(join(tmpdir(), "attic-zip-"));
  await Bun.write(join(work, "disk.zip"), cloud.bytes(`${result}/${MENDED_DISK}`));
  await $`unzip -q disk.zip -d out`.cwd(work);
  expect(await readDisk(join(work, "out"))).toEqual(bench);
  await rm(work, { recursive: true });

  const before = cloud.files;
  expect(await round()).toMatchObject({ waiting: 0, disks: [], privateDisks: 0 });
  expect(cloud.files).toEqual(before);
  expect(cloud.calls.filter(({ method }) => !["GET", "POST"].includes(method))).toEqual([]);
  expect((await list()).rounds.map(({ disks }) => disks.length)).toEqual([0, 1]);
}, 120_000);

test("a changed setting is in the report and in the settings file", async () => {
  const cloud = standIn();
  cloud.drop("Attic/Fast.zip", zip(await programFile("TOOFAST")));
  const { site, round } = await open(cloud);
  const disk = (await round()).disks[0]!;
  expect(disk).toMatchObject({ verdict: "remembers", folder: "Fast - mended" });
  const { cycles } = site.repairs.store.get(disk.repairId!)!.setup!.config;
  expect(cycles).not.toBe(DEFAULT_CONFIG.cycles);
  expect(cloud.files.get(`Attic/Fast - mended/${README}`)).toContain(`WHAT IS DIFFERENT NOW\r\n- Set the speed to ${cycles.toLocaleString("en")} cycles.`);
  const settings = cloud.files.get(`Attic/Fast - mended/${SETTINGS}`)!.split("\r\n");
  expect(settings).toContain(`cycles=${cycles}`);
  expect(settings.slice(-4)).toEqual(["mount c .", "c:", "C:\\TOOFAST.COM", ""]);
}, 120_000);

test("a family's own disk is never shown, whatever it is called", async () => {
  const cloud = standIn();
  cloud.drop("attic/Shop Ledger.zip", PRIVATE);
  const { site, round, list } = await open(cloud);
  const disk = (await round()).disks[0]!;
  // Nobody showed how to save in it, and no model is set up, so that is not claimed.
  expect(disk).toMatchObject({ title: "Shop Ledger", folder: "Shop Ledger - runs, saving not proved", verdict: "responds", isPublic: false, originalsUnchanged: true });
  expect(disk.writtenBack).toEqual([README, MENDED_DISK, SETTINGS, "CUST.DBF.csv", NOTE]);
  expect(cloud.files.get("attic/Shop Ledger - runs, saving not proved/CUST.DBF.csv")).toContain("NAME\r\nRao");
  expect(cloud.files.get(`attic/Shop Ledger - runs, saving not proved/${README}`)).toContain("saving isn't proved");

  const seen = await (await site.get("/api/box/rounds")).text();
  expect(JSON.parse(seen)).toEqual({ running: false, rounds: [{ id: expect.any(String), startedAt: expect.any(Number), tookMs: expect.any(Number), waiting: 0, problem: null, privateDisks: 1, disks: [] }] });
  for (const secret of ["Ledger", "CUST", disk.repairId!]) expect(seen).not.toContain(secret);
  expect((await site.get(`/api/repairs/${disk.repairId}`)).status).toBe(404);
  const owners = await list(site.asOwner);
  expect(owners).toMatchObject({ folder: "Attic", rounds: [{ privateDisks: 1, disks: [disk] }] });

  // Deleting the repair takes its names out of the log too.
  expect((await fetch(`${site.url}/api/repairs/${disk.repairId}`, { method: "DELETE", headers: site.asOwner })).status).toBe(200);
  expect(await (await site.get("/api/box/rounds", site.asOwner)).text()).not.toContain("Ledger");
  expect((await round()).disks).toEqual([]);
}, 120_000);

test("a new Sprite reads in Box what was done, and only a changed disk is done again", async () => {
  const cloud = standIn();
  cloud.drop("Attic/Dad's floppy/SMITH/FOLDER.COM", (await programFile("FOLDER")).contents);
  const first = await open(cloud);
  const one = (await first.round()).disks[0]!;
  // The program is free, but the name of the folder around it is the family's.
  expect(one).toMatchObject({ folder: "Dad's floppy - mended", title: "Shop Ledger", verdict: "remembers", files: 1, isPublic: false });
  for (const path of ["/api/box/rounds", "/api/repairs"]) expect(await (await first.site.get(path)).text()).not.toMatch(/SMITH|Ledger/);
  expect((await first.site.get(`/api/repairs/${one.repairId}`)).status).toBe(404);
  await first.site.close();

  const { round } = await open(cloud);
  expect(await round()).toMatchObject({ disks: [], waiting: 0 });
  cloud.drop("Attic/Dad's floppy/SMITH/CUST.DBF", table());
  const again = (await round()).disks[0]!;
  expect(again).toMatchObject({ title: "Dad's floppy", files: 2, isPublic: false, originalsUnchanged: true });
  expect((await round()).disks).toEqual([]);
}, 120_000);

test("what can't be mended gets an honest report, and is not tried every night", async () => {
  const cloud = standIn();
  cloud.drop("Attic/torn.zip", FREE.slice(0, 200));
  cloud.drop("Attic/Letters/ANITA.TXT", "Dear Anita");
  cloud.drop("Attic/third.zip", "PK");
  cloud.drop("Attic/Still empty/x", "");
  cloud.takeAway("Attic/Still empty/x");
  const { site, round } = await open(cloud);
  const done = await round();
  expect(done).toMatchObject({ waiting: 1, problem: null, privateDisks: 2 });
  const byName = Object.fromEntries(done.disks.map((disk) => [disk.from, disk]));
  expect(Object.keys(byName).sort()).toEqual(["Letters", "torn.zip"]);
  for (const disk of done.disks) {
    expect(disk).toMatchObject({ verdict: null, attempts: 0, repairId: null, folder: `${disk.from!.replace(".zip", "")} - not mended`, writtenBack: [README, NOTE], originalsUnchanged: true });
    const report = cloud.files.get(`Attic/${disk.folder}/${README}`)!;
    expect(report).toContain("It is not mended.");
    expect(report).toContain(disk.problem!);
    expect(report).not.toContain(MENDED_DISK);
  }
  expect(byName.Letters!.problem).toBe("There is no DOS program on this disk.");
  expect(await round()).toMatchObject({ waiting: 0, disks: [{ from: "third.zip" }] });
  expect((await round()).disks).toEqual([]);
  // What a disk holds never gets into the error log.
  expect(site.failures).toEqual([]);
}, 120_000);

test("a disk that is too big is never fetched", async () => {
  const cloud = standIn();
  cloud.drop("Attic/huge.zip", new Uint8Array(51 * 1024 * 1024));
  const { round } = await open(cloud);
  expect((await round()).disks[0]).toMatchObject({ problem: "This is too big. The limit is 50 MB.", folder: "huge - not mended" });
  expect(cloud.calls.some(({ path }) => path.endsWith("/content") && path.startsWith("/2.0/files"))).toBe(false);
}, 120_000);

test("when Box is down nothing starts, and when it stops half-way the disk is done again", async () => {
  const refused = new Set([README]);
  const cloud = standIn({ refuse: (name) => (refused.has(name) ? 507 : 0) });
  cloud.drop("Attic/Shop.zip", FREE);
  const { site, round, list } = await open(cloud);
  cloud.state.down = true;
  const answer = await site.post("/api/box/round", {});
  expect(answer.status).toBe(502);
  expect(await answer.json()).toEqual({ error: "Box didn't answer, so the round didn't start." });
  expect((await list()).rounds).toEqual([]);

  cloud.state.down = false;
  // The sign-in that the connector keeps can lapse for some seconds.
  cloud.state.lapses = 2;
  expect(await round()).toMatchObject({ waiting: 1, problem: expect.stringContaining("Box stopped answering."), disks: [{ verdict: "remembers", writtenBack: [], originalsUnchanged: null }] });
  expect(cloud.files.size).toBe(1);

  refused.clear();
  const again = (await round()).disks[0]!;
  // The folder that was cut short stays as it is, because Attic deletes nothing.
  expect(again.folder).toMatch(/^Shop - mended \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d$/);
  expect(again.writtenBack).toContain(NOTE);
  expect((await round()).disks).toEqual([]);
}, 120_000);

test("a disk that always fails is given up after three rounds", async () => {
  const cloud = standIn({ refuse: () => 507 });
  cloud.drop("Attic/torn.zip", FREE.slice(0, 200));
  const { round } = await open(cloud);
  for (let i = 0; i < 3; i++) expect(await round()).toMatchObject({ waiting: 1, disks: [{ from: "torn.zip", writtenBack: [] }] });
  expect(await round()).toMatchObject({ waiting: 0, disks: [] });
}, 120_000);

test("it says so when the original changed in Box during the round", async () => {
  const cloud = standIn({ wait: 5 });
  cloud.drop("Attic/Letters/ANITA.TXT", "Dear Anita");
  const { round } = await open(cloud);
  const running = round();
  // Its result folder is being made, so the report is already written.
  while (!cloud.calls.some(({ method, path }) => method === "POST" && path === "/2.0/folders")) await Bun.sleep(1);
  cloud.drop("Attic/Letters/ANITA.TXT", "Dear Anita, again");
  expect((await running).disks[0]).toMatchObject({ originalsUnchanged: false, folder: "Letters - not mended" });
  // The new version is a new disk.
  expect((await round()).disks[0]).toMatchObject({ originalsUnchanged: true });
  expect((await round()).disks).toEqual([]);
}, 120_000);

test("only the owner starts a round, or the command on this same computer, and only one at a time", async () => {
  const cloud = standIn({ wait: 50 });
  cloud.drop("Attic/Shop.zip", FREE.slice(0, 200));
  const { site, list } = await open(cloud);
  const start = (headers: Record<string, string>) => fetch(`${site.url}/api/box/round`, { method: "POST", headers });
  const key = await Bun.file(join(site.root, "box-round.key")).text();
  expect((await Bun.file(join(site.root, "box-round.key")).stat()).mode & 0o777).toBe(0o600);
  expect((await start({ origin: site.url })).status).toBe(401);
  for (const wrong of ["", "x", key.slice(1), `${key}x`, "x".repeat(key.length)]) expect((await start({ origin: site.url, "x-attic-round": wrong })).status).toBe(401);
  expect((await start({ "x-attic-round": key })).status).toBe(403);
  // The key opens this one thing.
  expect((await site.get("/api/owner", { "x-attic-round": key })).status).toBe(401);
  expect(cloud.calls).toEqual([]);

  const command = Bun.spawn([process.execPath, "ops/box-round.ts"], {
    cwd: join(import.meta.dir, ".."), env: { PATH: process.env.PATH!, ATTIC_DATA: site.root, PORT: String(site.server.port) }, stdout: "pipe", stderr: "pipe",
  });
  while (!(await list()).running) await Bun.sleep(5);
  expect((await start(site.asOwner)).status).toBe(409);
  const said = (await new Response(command.stdout).text()) + (await new Response(command.stderr).text());
  expect(await command.exited).toBe(0);
  expect(said).toMatch(/^Box round: 1 looked at in \d+ s\. Free programs: none\. Private disks: 1\. Left for the next round: 0\.\n$/);
  expect(await list()).toMatchObject({ running: false, rounds: [{ privateDisks: 1 }] });
}, 120_000);

test("with Box off there is no round", async () => {
  site = await startSite();
  expect((await site.post("/api/box/round", {})).status).toBe(404);
  expect(await (await site.get("/api/box/rounds")).json()).toEqual({ running: false, rounds: [] });
});

test("stopping Attic ends the round, and the disk waits for the next one", async () => {
  const cloud = standIn();
  cloud.drop("Attic/Shop.zip", FREE);
  const first = await open(cloud);
  const answer = first.site.post("/api/box/round", {}).catch(() => null);
  while (!first.site.repairs.running) await Bun.sleep(1);
  await first.site.close();
  await answer;
  expect(cloud.files.size).toBe(1);
  const { round } = await open(cloud);
  expect(await round()).toMatchObject({ waiting: 0, disks: [{ folder: "Shop - mended" }] });
}, 120_000);

test("our own zip can be read by ours and by others, with its empty folders", async () => {
  const disk = { files: [{ path: "A.TXT", contents: new TextEncoder().encode("hello hello hello") }, { path: "D/EMPTY.DAT", contents: new Uint8Array(0) }], folders: ["D", "D/NEW"] };
  const made = writeZip(disk);
  expect(intake([{ path: "x.zip", contents: made }]).files).toEqual(disk.files);
  const work = await mkdtemp(join(tmpdir(), "attic-zip-"));
  await Bun.write(join(work, "x.zip"), made);
  expect(await $`unzip -tq x.zip`.cwd(work).text()).toContain("No errors detected");
  await rm(work, { recursive: true });
});
