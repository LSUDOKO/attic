import { expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readDisk } from "../src/engine/disk";
import type { Attempt } from "../src/repair/loop";
import type { ProofPlan, ProofRound } from "../src/repair/proof";
import { alreadyThere, wordIn, type WordRun, WordRuns } from "../src/server/word";
import { DEFAULT_CONFIG } from "../src/types";
import type { Workshop } from "../src/workshop";
import { LEDGER_PLAN } from "./judging";
import { type Program, programFile, waitFor } from "./programs";
import { connect, type Site, startSite, visitorCookie } from "./site";

/** Puts a program on the shelf as if a repair had proved that it saves. */
async function proved(site: Site, program: Program, plan: ProofPlan = LEDGER_PLAN) {
  const id = crypto.randomUUID();
  const { store } = site.repairs;
  const config = { ...DEFAULT_CONFIG, command: `${program}.COM` };
  store.start({ id, title: program, story: "", isPublic: true });
  store.addAttempt(id, { number: 1, verdict: "remembers", kept: true, proof: { plan, rounds: [], failed: null }, evidence: { screens: [] } } as unknown as Attempt);
  store.finish(id, { verdict: "remembers", stopped: "remembers", lastWord: null, setup: { config, changes: [] } });
  await site.shelve(program, program.toLowerCase(), id);
}
const visitor = async (site: Site) => ({ cookie: await visitorCookie(site), origin: site.url });
type Visitor = Awaited<ReturnType<typeof visitor>>;
const ask = (site: Site, who: Visitor | { origin: string }, word: unknown, slug = "ledger") => site.post(`/api/shelf/${slug}/word`, { word }, who);
const started = async (response: Response) => {
  expect(response.status).toBe(202);
  return ((await response.json()) as { id: string }).id;
};
async function ended(look: () => Promise<WordRun> | WordRun): Promise<WordRun> {
  for (;;) {
    const run = await look();
    if (run.state !== "running") return run;
    await Bun.sleep(100);
  }
}
const follow = (site: Site, who: Visitor, id: string) => ended(async () => (await site.get(`/api/words/${id}`, who)).json() as Promise<WordRun>);
const states = (run: WordRun): Record<string, string> => Object.fromEntries(run.steps.map(({ name, state }) => [name, state]));
const ALL_DONE = { typed: "done", saved: "done", "thrown away": "done", started: "done", opened: "done", found: "done" } as const;
/** On Fly.io the workshop is the Bench. A visitor's computer must never go there, because a repair may be running on it. */
const noWorkshop = new Proxy({} as Workshop, { get: () => () => Promise.reject(new Error("A visitor reached the Bench")) });

test("a visitor's word is saved, and found again on a new computer", async () => {
  const site = await startSite({ ATTIC_ROLE: "desk" }, { workshop: noWorkshop });
  try {
    await proved(site, "LEDGER");
    const [me, other] = [await visitor(site), await visitor(site)];
    const id = await started(await ask(site, me, "Mission"));
    expect(site.live.running).toBe(1);
    const early = await (await site.get(`/api/words/${id}`, me)).json();
    expect(early).toMatchObject({ state: "running", answer: null, tookMs: null, word: "MISSION", title: "LEDGER", slug: "ledger", limitMs: 90_000 });
    expect(early.steps[0]).toEqual({ name: "typed", state: "running", atMs: null, screens: expect.any(Array) });

    // One at a time for each visitor, and nobody else can look, with or without the id.
    expect((await ask(site, me, "SNOW")).status).toBe(409);
    for (const [who, path] of [[other, id], [{}, id], [me, crypto.randomUUID()], [me, "x"]] as const) expect((await site.get(`/api/words/${path}`, who)).status).toBeOneOf([401, 404]);

    const run = await follow(site, me, id);
    expect(run.answer).toStartWith("Attic found “MISSION” on a new computer");
    expect(run.state).toBe("found");
    expect(states(run)).toEqual(ALL_DONE);
    const [typed, saved, thrown, fresh, opened] = run.steps;
    expect(typed!.screens.at(-1)).toMatchObject({ after: "typed MISSION", text: expect.stringContaining("MISSION"), png: expect.any(String), width: 640 });
    expect(saved!.screens.map(({ after }) => after)).toEqual(["enter", "saw Record saved"]);
    expect(thrown!.screens).toEqual([]);
    expect(fresh!.screens.map(({ after }) => after)).toEqual(["start-up"]);
    expect(fresh!.screens[0]!.text).not.toContain("MISSION");
    expect(opened!.screens.at(-1)!.text).toContain("MISSION");
    const times = run.steps.map(({ atMs }) => atMs!);
    expect(times).toEqual(times.toSorted((a, b) => a - b));
    expect(run.tookMs).toBeGreaterThanOrEqual(times.at(-1)!);

    // The word is nowhere on our disk, the program on the shelf is as it was, and the place is free again.
    const { files } = await readDisk(site.root);
    expect(files.filter(({ contents }) => Buffer.from(contents).toString("latin1").toUpperCase().includes("MISSION"))).toEqual([]);
    expect((await readDisk(join(site.root, "shelf/ledger/disk"))).files.map(({ path }) => path)).toEqual(["LEDGER.COM"]);
    expect(await readdir(join(site.root, "words"))).toEqual([]);
    expect(site.live.running).toBe(0);
    expect(site.failures).toEqual([]);
  } finally {
    await site.close();
  }
}, 120_000);

test("a word that isn't there is never called found", async () => {
  const site = await startSite();
  try {
    await proved(site, "NOSAVE");
    await proved(site, "HIDDEN");
    const [nosave, hidden] = await Promise.all(["nosave", "hidden"].map(async (slug) => {
      const me = await visitor(site);
      return follow(site, me, await started(await ask(site, me, "SNOW", slug)));
    }));
    expect(nosave).toMatchObject({ state: "not-found", answer: "Attic did not find “SNOW”. No file on the disk changed." });
    expect(states(nosave!)).toEqual({ typed: "done", saved: "failed", "thrown away": "waiting", started: "waiting", opened: "waiting", found: "waiting" });
    expect(hidden).toMatchObject({ state: "not-found", answer: "Attic did not find “SNOW”. The word was not on the screen after the restart." });
    expect(states(hidden!)).toEqual({ ...ALL_DONE, found: "failed" });
  } finally {
    await site.close();
  }
}, 120_000);

test("only a real word, in a program that proved it saves", async () => {
  const site = await startSite({ ATTIC_VISITS_PER_DAY: "0" });
  try {
    await proved(site, "LEDGER");
    await proved(site, "NOSAVE", { ...LEDGER_PLAN, token: { letters: "digits", length: 8 } });
    await proved(site, "HIDDEN", { ...LEDGER_PLAN, token: { letters: "letters", length: 6 } });
    await site.shelve("BLANKS");
    const me = await visitor(site);
    for (const word of ["", "AB", "ABCDEFGHI", "SNOW1", "TWO WORDS", "ÉTÉS", "ßßß", "A\nBC", "SNOW\n", 7, null]) expect((await ask(site, me, word)).status, String(word)).toBe(400);
    expect((await site.post("/api/shelf/ledger/word", { word: "SNOW", more: 1 }, me)).status).toBe(400);
    // On the disk as it is, in another letter case, and only as a part of a longer word.
    for (const word of ["shop", "GOODBYE", "TOM"]) {
      const refused = await ask(site, me, word);
      expect(refused.status, word).toBe(422);
      expect((await refused.json()).error).toContain("would prove nothing");
    }
    expect((await ask(site, me, "KITTENS", "hidden")).status).toBe(422);
    expect((await ask(site, me, "SNOW", "nosave")).status).toBe(409);
    expect((await ask(site, me, "SNOW", "blanks")).status).toBe(409);
    expect((await ask(site, me, "SNOW", "nothing")).status).toBe(404);
    expect((await ask(site, { origin: site.url }, "SNOW")).status).toBe(403);
    expect((await ask(site, { ...me, origin: "https://evil.example" }, "SNOW")).status).toBe(403);
    // A good word gets as far as the daily limit, which is used up here, and keeps no place.
    expect((await ask(site, me, "SNOW")).status).toBe(429);
    expect(site.live.running).toBe(0);
  } finally {
    await site.close();
  }
});

test("out of what somebody says comes the longest word that fits, or nothing", () => {
  for (const [said, word] of [
    ["Mothy.", "MOTHY"], ["My word is snow.", "WORD"], ["um, a big penguin!", "PENGUIN"], ["Don't", "DONT"], ["José", "JOSE"], ["ice-cream", "ICECREAM"],
    ["", ""], ["Hi.", ""], ["Grandmother", ""], ["1234 42", ""], ["नमस्ते", ""], ["Grandmother's cat", "CAT"],
  ] as const) expect(wordIn(said), said).toBe(word);
});

test("a word on a recorded screen or in a recorded file name is already there", () => {
  const disk = { files: [{ path: "BIN/EDIT.EXE", contents: new Uint8Array() }], folders: ["BIN"] };
  const seen = (text: string, files: string[] = []) => ({ screens: [{ text }], files, folders: [] });
  const rounds = [{ token: "QWKHTRAB", save: seen("File  Help\nQWKHTRAB", ["NOTE.TXT"]), open: seen("Saturday SNQWKHTRABOW"), failed: null }] as unknown as ProofRound[];
  for (const word of ["EDIT", "HELP", "SATURDAY", "NOTE"]) expect(alreadyThere(word, disk, rounds), word).toBe(true);
  // The random word of the recorded proof doesn't count, and the letters around it don't join up.
  for (const word of ["QWKHTRAB", "SNOW"]) expect(alreadyThere(word, disk, rounds), word).toBe(false);
});

test("words share the computers and the daily limit with everybody", async () => {
  const site = await startSite({ ATTIC_MACHINES: "1", ATTIC_VISITS_PER_DAY: "2" });
  try {
    await proved(site, "LEDGER");
    const [first, second, third] = [await visitor(site), await visitor(site), await visitor(site)];
    const id = await started(await ask(site, first, "SNOW"));
    const busy = await ask(site, second, "SNOW");
    expect(busy.status).toBe(503);
    expect((await busy.json()).error).toContain("All computers are in use");
    await follow(site, first, id);
    // Being turned away cost nothing, so there is one left for today. It is given to a live computer, and that one is in the way too.
    const page = await connect(site, "shelf=ledger", second);
    await page.shows("SHOP LEDGER");
    expect((await ask(site, third, "SNOW")).status).toBe(503);
    await page.close();
    await site.live.stopAll();
    const used = await ask(site, third, "SNOW");
    expect(used.status).toBe(429);
    expect((await used.json()).error).toContain("Too many computers were started today");
  } finally {
    await site.close();
  }
}, 120_000);

async function directly(options: { limitMs?: number; keepMs?: number }, work: (runs: WordRuns, root: string, failures: unknown[]) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), "attic-word-"));
  const failures: unknown[] = [];
  try {
    await Bun.write(join(root, "words/left-by-a-crash/LEDGER.DAT"), "SNOW");
    await work(await WordRuns.open(root, (error) => failures.push(error), options), root, failures);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
const newRun = async (plan = LEDGER_PLAN) => ({
  visitor: "me", slug: "ledger", word: "SNOW", plan, disk: { files: [await programFile("LEDGER")], folders: [] },
  recipe: { title: "Ledger", config: { ...DEFAULT_CONFIG, command: "LEDGER.COM" }, answers: [] },
});

test("a run that takes too long is stopped, cleaned up and then forgotten", () => directly({ limitMs: 2_500, keepMs: 300 }, async (runs, root) => {
  expect(await readdir(root)).toEqual([]);
  let over = 0;
  const began = performance.now();
  const id = runs.start(await newRun(), () => over++);
  const run = await ended(() => runs.get(id, "me")!);
  expect(performance.now() - began).toBeLessThan(4_000);
  expect(run.state).toBe("stopped");
  expect(run.answer).toContain("longer than 2.5 seconds");
  expect(run.steps.filter(({ state }) => state === "failed")).toHaveLength(1);
  expect(run.steps.at(-1)!.state).toBe("waiting");
  expect([over, runs.isBusy("me"), await readdir(join(root, "words"))]).toEqual([1, false, []]);
  await Bun.sleep(500);
  expect(runs.get(id, "me")).toBeNull();
}), 20_000);

test("our own failure is not blamed on the program, and the place is given back", () => directly({}, async (runs, _, failures) => {
  let over = 0;
  const id = runs.start({ ...(await newRun()), disk: { files: [{ path: "../../OUT.TXT", contents: new Uint8Array() }], folders: [] } }, () => over++);
  const run = await ended(() => runs.get(id, "me")!);
  expect(run).toMatchObject({ state: "stopped", answer: expect.stringContaining("on our side") });
  expect([over, runs.isBusy("me"), failures.length]).toEqual([1, false, 1]);
}));

test("a computer that freezes says nothing about the program", () => directly({}, async (runs, root, failures) => {
  const base = await newRun();
  const id = runs.start({ ...base, disk: { files: [await programFile("FREEZE")], folders: [] }, recipe: { ...base.recipe, config: { ...DEFAULT_CONFIG, command: "FREEZE.COM" } } }, () => {});
  const run = await ended(() => runs.get(id, "me")!);
  expect(run).toMatchObject({ state: "stopped", answer: expect.stringContaining("stopped answering") });
  expect([await readdir(join(root, "words")), failures]).toEqual([[], []]);
}), 120_000);

test("a plan that counts the letters of its own word still works for another word", () => directly({}, async (runs) => {
  const at = LEDGER_PLAN.save.findIndex((step) => step.type === "text" && step.text === "{{TOKEN}}") + 1;
  const id = runs.start(await newRun({ ...LEDGER_PLAN, save: LEDGER_PLAN.save.toSpliced(at, 0, waitFor("col 11")) }), () => {});
  expect((await ended(() => runs.get(id, "me")!)).state).toBe("found");
}), 40_000);
