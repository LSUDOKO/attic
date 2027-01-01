import { afterEach, expect, test } from "bun:test";
import { sha1Of } from "../src/export/box";
import { LISTEN, MENDED_DISK, README } from "../src/export/readme";
import { writeZip } from "../src/export/zip";
import { intake } from "../src/intake";
import { MAX_RECORDING, type Voice, VoiceFailed } from "../src/voice/deepgram";
import { type Cloud, standIn, table } from "./cloud";
import { programFile } from "./programs";
import { type Site, startSite } from "./site";

let site: Site | undefined;
afterEach(async () => {
  await site?.close();
  site = undefined;
});

const zip = (...files: { path: string; contents: Uint8Array }[]) => writeZip({ files, folders: [] });
/** One of our own free programs, and the same with a family's table next to it. */
const FREE = zip(await programFile("FOLDER"));
const PRIVATE = zip(await programFile("FOLDER"), { path: "CUST.DBF", contents: table() });
const TORN = FREE.slice(0, 200);
const WORDS = "Press zebra to save";
const SOUND = "the sound of a voice";

/** Stands in for Deepgram. */
const fake = (more: Partial<Voice> = {}) => {
  const heard: string[] = [];
  const voice: Voice = { listen: async (audio, type) => (heard.push(`${type} ${new TextDecoder().decode(audio)}`), ` ${WORDS},\n  she said. `), speak: async () => new Uint8Array([0xff, 0xfb, 1]), ...more };
  return { voice, heard };
};
type Shown = { from: string; folder: string; files: number; verdict: string | null; repairId: string; writtenBack: string[]; originalsUnchanged: boolean; isPublic: boolean };
type Round = { problem: string | null; privateDisks: number; disks: Shown[] };

async function open(cloud: Cloud, voice: Voice | null) {
  const stories: string[] = [];
  const here = (site = await startSite({}, { box: cloud.box, voice, advisorFor: (story) => (stories.push(story), undefined) }));
  const round = async () => ((await (await here.post("/api/box/round", {})).json()) as { done: Round }).done;
  return { site: here, stories, round, report: (disk: Shown) => cloud.files.get(`Attic/${disk.folder}/${README}`)! };
}
const noteOf = (cloud: Cloud, disk: Shown) => JSON.parse(cloud.files.get(`Attic/${disk.folder}/attic-note.json`)!);
const named = (round: Round, name: string) => round.disks.find(({ from }) => from === name)!;

test("a recording next to a zip tells the repair what the family remembers, and no stranger sees the words", async () => {
  const cloud = standIn();
  // Exactly a free program, which would be public without the recording.
  cloud.drop("Attic/Mined editor.zip", FREE);
  cloud.drop("Attic/mined EDITOR.M4A", SOUND);
  const { voice, heard } = fake();
  const { site, stories, round, report } = await open(cloud, voice);
  const done = await round();
  const disk = done.disks[0]!;
  expect(done).toMatchObject({ problem: null, privateDisks: 1 });
  expect(disk).toMatchObject({ from: "Mined editor.zip", folder: "Mined editor - mended", files: 1, verdict: "remembers", originalsUnchanged: true, isPublic: false });
  expect(heard).toEqual([`audio/mp4 ${SOUND}`]);
  expect(stories).toEqual([`${WORDS}, she said.`]);

  expect(report(disk)).toContain(`This is what Attic heard in mined EDITOR.M4A:\r\n"${WORDS}, she said."`);
  expect(report(disk)).toContain("The disk and the recording are exactly as you left them.");
  expect(report(disk)).toContain(LISTEN);
  expect(disk.writtenBack).toContain(LISTEN);
  expect(intake([{ path: "x.zip", contents: cloud.bytes(`Attic/${disk.folder}/${MENDED_DISK}`) }]).files.map(({ path }) => path)).toEqual(["FOLDER.COM"]);

  for (const path of ["/api/box/rounds", "/api/repairs", "/api/shelf"]) expect(await (await site.get(path)).text(), path).not.toMatch(/zebra|mined/i);
  for (const path of ["", "/events", "/report", "/screen"]) expect((await site.get(`/api/repairs/${disk.repairId}${path}`)).status).toBe(404);
  expect((await (await site.get(`/api/repairs/${disk.repairId}`, site.asOwner)).json()).repair.story).toBe(`${WORDS}, she said.`);
  // Not in the log of the rounds either, nor in the note that stays in Box.
  expect(JSON.stringify([noteOf(cloud, disk), site.repairs.store.rounds()])).not.toContain("zebra");
  expect(site.failures).toEqual([]);
  expect((await round()).disks).toEqual([]);
}, 120_000);

test("a recording that comes later makes the disk new again, and without one a disk is known as before", async () => {
  const cloud = standIn();
  cloud.drop("Attic/Shop.zip", TORN);
  cloud.drop("Attic/Letters/ANITA.TXT", "Dear Anita");
  const { site, round, report } = await open(cloud, fake().voice);
  const first = await round();
  // The way both were made before there were recordings, so what was done then stays done.
  expect(noteOf(cloud, named(first, "Shop.zip")).print).toBe(sha1Of(TORN));
  expect(noteOf(cloud, named(first, "Letters")).print).toBe(sha1Of(JSON.stringify([["ANITA.TXT", cloud.idOf("Attic/Letters/ANITA.TXT"), sha1Of("Dear Anita")]])));
  expect((await round()).disks).toEqual([]);

  cloud.drop("Attic/Shop.mp3", SOUND);
  cloud.drop("Attic/Letters/Voice 001.ogg", SOUND);
  const again = await round();
  expect(again.disks.map(({ from }) => from).sort()).toEqual(["Letters", "Shop.zip"]);
  for (const disk of again.disks) expect(disk).toMatchObject({ originalsUnchanged: true, files: 1 });
  expect(report(named(again, "Shop.zip"))).toContain("Attic did not use Shop.mp3, because the disk itself could not be opened.");
  expect((await round()).disks).toEqual([]);
  expect(site.failures).toEqual([]);
}, 120_000);

test("whatever goes wrong with a recording, the repair goes on and the report says why", async () => {
  const broken = standIn();
  broken.drop("Attic/Shop.zip", PRIVATE);
  broken.drop("Attic/Shop.webm", SOUND);
  const fail = () => Promise.reject(new VoiceFailed("Deepgram answered 500"));
  const first = await open(broken, fake({ listen: fail, speak: fail }).voice);
  const disk = (await first.round()).disks[0]!;
  expect(disk).toMatchObject({ verdict: "responds", originalsUnchanged: true });
  expect(disk.writtenBack).toContain(MENDED_DISK);
  expect(disk.writtenBack).not.toContain(LISTEN);
  expect(first.report(disk)).toContain("Attic did not use Shop.webm, because the voice service didn't answer.");
  expect(first.report(disk)).not.toContain(LISTEN);
  expect(first.stories).toEqual([""]);
  expect((await first.round()).disks).toEqual([]);
  await first.site.close();

  for (const [voice, why] of [
    [null, "voice isn't set up on this Attic"],
    [fake({ listen: async () => " " }).voice, "no words were heard in it"],
    // Something that isn't Deepgram may answer with a page.
    [fake({ listen: async () => JSON.parse(WORDS) }).voice, "the voice service didn't answer"],
  ] as const) {
    const cloud = standIn();
    cloud.drop("Attic/Letters/ANITA.TXT", "Dear Anita");
    cloud.drop("Attic/Letters/a.flac", SOUND);
    const { site, round, report } = await open(cloud, voice);
    expect(report((await round()).disks[0]!)).toContain(`Attic did not use a.flac, because ${why}.`);
    await site.close();
  }
}, 120_000);

test("a recording that is too big is never fetched", async () => {
  const cloud = standIn();
  cloud.drop("Attic/Letters/ANITA.TXT", "Dear Anita");
  cloud.drop("Attic/Letters/long.mp3", new Uint8Array(MAX_RECORDING + 1));
  const { voice, heard } = fake();
  const { round, report } = await open(cloud, voice);
  expect(report((await round()).disks[0]!)).toContain("Attic did not use long.mp3, because it is bigger than 10 MB.");
  expect(heard).toEqual([]);
  expect(cloud.calls.filter(({ path }) => path.startsWith("/2.0/files"))).toHaveLength(1);
}, 120_000);

test("a recording is never a disk or a file of one, and the program keeps its own sounds", async () => {
  const cloud = standIn();
  cloud.drop("Attic/holiday.mp3", SOUND);
  cloud.drop("Attic/Only talk/one.m4a", SOUND);
  cloud.drop("Attic/Dad/SHOP/ANITA.TXT", "Dear Anita");
  cloud.drop("Attic/Dad/SHOP/DING.WAV", "ding");
  cloud.drop("Attic/Dad/SHOP/b.aac", "second");
  cloud.drop("Attic/Dad/SHOP/Recording one.m4a", "first");
  const { voice, heard } = fake();
  const { round, report } = await open(cloud, voice);
  const done = await round();
  expect(done.disks).toMatchObject([{ from: "Dad", files: 2 }]); // DING.WAV is the program's own.
  expect(heard).toEqual(["audio/mp4 first"]);
  expect(report(done.disks[0]!)).toContain("heard in SHOP/Recording one.m4a:");
  expect(report(done.disks[0]!)).toContain("It did not use SHOP/b.aac.\r\nThe recordings are not on the mended disk.");
}, 120_000);

test("it says so when the recording changed in Box during the round", async () => {
  const cloud = standIn({ wait: 5 });
  cloud.drop("Attic/Shop.zip", TORN);
  cloud.drop("Attic/Shop.m4a", SOUND);
  const { round } = await open(cloud, fake().voice);
  const running = round();
  while (!cloud.calls.some(({ method, path }) => method === "POST" && path === "/2.0/folders")) await Bun.sleep(1);
  cloud.drop("Attic/Shop.m4a", "another sound");
  expect((await running).disks[0]).toMatchObject({ originalsUnchanged: false });
}, 120_000);

test("a very long story is cut, and stopping Attic doesn't wait for Deepgram", async () => {
  const cloud = standIn();
  cloud.drop("Attic/Letters/ANITA.TXT", "Dear Anita");
  cloud.drop("Attic/Letters/a.mp3", SOUND);
  const first = await open(cloud, fake({ listen: async () => "word ".repeat(600) }).voice);
  const said = first.report((await first.round()).disks[0]!);
  expect(said).toContain("There was more, but Attic uses only this much.");
  expect(said.match(/"(word[^"]*)"/)![1]).toHaveLength(2_000);
  await first.site.close();

  // A new recording under the same name makes the disk new, so Attic listens again.
  cloud.drop("Attic/Letters/a.mp3", `${SOUND}, again`);
  const asked = Promise.withResolvers<void>();
  const listen: Voice["listen"] = (_, __, signal) => (asked.resolve(), new Promise((_, reject) => signal!.addEventListener("abort", () => reject(new VoiceFailed("gone")))));
  const { site } = await open(cloud, fake({ listen }).voice);
  const answer = site.post("/api/box/round", {}).catch(() => null);
  await asked.promise;
  await site.close();
  await answer;
  expect([...cloud.files.keys()].filter((path) => path.endsWith(README))).toHaveLength(1);
}, 120_000);
