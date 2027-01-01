import type { Server, ServerWebSocket } from "bun";
import { timingSafeEqual } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import evaluation from "../../docs/evaluation.json";
import { type Disk, intake, MAX_BYTES, MAX_FILES, Refused } from "../intake";
import { changedOriginals, type Checksums, keepOriginals } from "../intake/originals";
import { ProofPlan } from "../repair/proof";
import type { Memory } from "../repair/memory";
import { answersOf, LIMITS, type Outcome, type RepairOptions } from "../repair/loop";
import { type DiskFile, firstConfig, KEY_NAMES } from "../types";
import type { Workshop } from "../workshop";
import { Recipe } from "../workshop";
import { DISK_FOLDER, familyFolder, RECIPE_FILE } from "../workshop/local";
import { type Box, BoxFailed, sendToBox } from "../export/box";
import { dbfToCsv } from "../export/dbf";
import { benchApi, slowly } from "./bench";
import { DailyCap, RateLimit } from "./limits";
import { Full, type LiveMachine, LiveMachines, type Watcher } from "./live";
import { Busy, type RepairEvent, Repairs } from "./repairs";
import { Rounds, roundsFor } from "./rounds";
import type { Settings } from "./settings";
import { Shelf } from "./shelf";
import { type RepairRow, RepairStore } from "../repair/store";
import { alreadyThere, Word, wordIn, WordRuns } from "./word";
import { readDisk } from "../engine/disk";
import { MAX_RECORDING, type Voice, VoiceFailed } from "../voice/deepgram";
import { reportFor } from "../voice/report";
import { packed, takesPacked } from "./page";

export type AppOptions = {
  settings: Settings;
  workshop: Workshop;
  /** Checks who is signed in. It is asked once, and then the owner has a session here. */
  isOwner(request: Request, address: string | undefined): Promise<boolean>;
  advisorFor?(story: string): RepairOptions["advisor"];
  /** Speech in and out. Everything works without it. */
  voice?: Voice | null;
  /** Where a family can send its files. Without it the button is not there. */
  box?: Box | null;
  /** What earlier repairs learned. */
  memory?: Memory | null;
  /** The built page: every path that isn't an API call gets one of these files. */
  page?: Map<string, Response>;
  onFailure?(error: unknown): void;
  /** What the page needs to know before anyone signs in. Nothing secret. */
  publicSettings?: Record<string, string | boolean | null>;
};

const VISIT_LIMIT_MS = 10 * 60_000;
const FAMILY_LIMIT_MS = 4 * 60 * 60_000;
/** The numbers on the limits page. */
const publicLimits = ({ ATTIC_VISITS_PER_DAY, ATTIC_MACHINES }: Settings) => ({
  visitMinutes: VISIT_LIMIT_MS / 60_000, familyHours: FAMILY_LIMIT_MS / 3_600_000, visitsPerDay: ATTIC_VISITS_PER_DAY, machines: ATTIC_MACHINES,
  attempts: LIMITS.attempts, repairMinutes: LIMITS.minutes,
});
const NO_VOICE = "Voice isn't set up here. Type it instead.";
const VISITOR_COOKIE = "attic-visitor";
const OWNER_COOKIE = "attic-owner";
const DAY_S = 24 * 60 * 60;
const OWNER_S = 12 * 60 * 60;
const MAX_JSON = 16 * 1024;
/** One spoken word. A browser makes about 60 KB of the four seconds that it records. */
const MAX_SPOKEN_WORD = 200 * 1024;
const SPOKEN_WORDS_PER_DAY = 200;
const MAX_KEYS_PER_SECOND = 60;
const FAMILY_NAME = /^[a-z0-9-]{20,64}$/;

const NewRepairBody = z.strictObject({
  disk: z.uuid(),
  program: z.string().max(64),
  title: z.string().trim().min(1).max(80),
  story: z.string().trim().max(2_000),
  savesNothing: z.boolean(),
  /** How to make a record and find it again, if the owner knows. */
  plan: ProofPlan.optional(),
});
const LiveMessage = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("hold"), key: z.int().min(1).max(400), down: z.boolean() }),
  z.strictObject({ type: z.literal("text"), text: z.string().min(1).max(200).regex(/^[ -~]+$/) }),
  z.strictObject({ type: z.literal("key"), key: z.enum(KEY_NAMES) }),
]);

type Seat = { folder: string; recipe: Recipe; limitMs: number; who: string; machine?: LiveMachine; watcher?: Watcher; behind?: boolean; keys: RateLimit; overLimit?: boolean };
type StoredDisk = { programs: Disk["programs"]; main: string | null; leftOut: string[]; sums: Checksums };

/** Lets a command on this same Sprite start a Box round. Nothing else opens with it, and it is new each time Attic starts. */
export const ROUND_KEY_FILE = "box-round.key";
export const ROUND_KEY_HEADER = "x-attic-round";

const HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
};
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { ...HEADERS, "cache-control": "no-store", ...headers } });
const problem = (status: number, message: string) => json({ error: message }, status);

export type App = { server: Server<Seat>; repairs: Repairs; shelf: Shelf; live: LiveMachines; stop(): Promise<void> };

/** The website and its API. One process serves everything that a role needs. */
export async function startApp(options: AppOptions): Promise<App> {
  const { settings, workshop, isOwner: signedIn, advisorFor, voice, memory, box, page, onFailure = () => {}, publicSettings = {} } = options;
  const root = settings.ATTIC_DATA;
  await mkdir(root, { recursive: true });
  const store = new RepairStore(join(root, "attic.sqlite"));
  const repairs = new Repairs(store, workshop, onFailure);
  const shelf = new Shelf(root);
  const live = new LiveMachines(settings.ATTIC_MACHINES);
  const words = await WordRuns.open(root, onFailure);

  const visitsToday = new DailyCap(settings.ATTIC_VISITS_PER_DAY);
  const reads = new RateLimit(300, 60_000);
  const starts = new RateLimit(20, 60_000);
  const toBox = new RateLimit(5, 60 * 60_000);
  const wordsSaid = new RateLimit(10, 10 * 60_000);
  const wordsSaidToday = new DailyCap(SPOKEN_WORDS_PER_DAY);
  const sending = new Set<string>();
  const listening = new Map<string, number>();
  const seats = new Map<string, ServerWebSocket<Seat>>();
  const tidy = setInterval(() => shelf.forgetOldVisits((folder) => live.has(folder)).catch(onFailure), 60 * 60_000);
  tidy.unref();

  const sessions = new Map<string, number>();
  const isOwner = async (request: Request) => {
    const end = sessions.get(cookieOf(request, OWNER_COOKIE) ?? "");
    return end === undefined ? signedIn(request, server.requestIP(request)?.address) : end > Date.now();
  };

  const newCookie = (name: string, value: string, maxAge: number) =>
    new Bun.Cookie(name, value, { httpOnly: true, sameSite: "strict", secure: settings.production, path: "/", maxAge }).toString();
  const addressOf = (request: Request, server: Server<Seat>) =>
    (settings.ATTIC_IP_HEADER && request.headers.get(settings.ATTIC_IP_HEADER)) || server.requestIP(request)?.address || "unknown";

  async function mayRead(id: string, request: Request) {
    const repair = store.get(id);
    return repair && (repair.isPublic || (await isOwner(request))) ? repair : null;
  }

  // ---- What the owner may do ----

  async function keepDisk(disk: Disk): Promise<string> {
    const id = crypto.randomUUID();
    const folder = join(root, "disks", id);
    const sums = await keepOriginals(join(folder, "originals"), disk.files);
    const { programs, main, leftOut } = disk;
    await Bun.write(join(folder, "disk.json"), JSON.stringify({ programs, main, leftOut, sums } satisfies StoredDisk));
    return id;
  }

  async function bringDisk(request: Request): Promise<Response> {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES + 5 * 1024 * 1024) return problem(413, "These files are too big. The limit is 50 MB.");
    const form = await request.formData().catch(() => null);
    if (!form) return problem(400, "No files arrived.");
    const entries = ([...form.entries()] as [string, unknown][]).filter((entry): entry is [string, File] => entry[1] instanceof File);
    if (entries.length === 0 || entries.length > MAX_FILES) return problem(400, entries.length ? "There are too many files." : "No files arrived.");
    // The form field holds the path inside the folder, because browsers drop it from the file's own name.
    const disk = intake(await Promise.all(entries.map(async ([path, file]) => ({ path, contents: await file.bytes() }))));
    const { programs, main, leftOut } = disk;
    return json({ id: await keepDisk(disk), files: disk.files.length, programs, main, leftOut }, 201);
  }

  async function startRepair(request: Request): Promise<Response> {
    const body = NewRepairBody.safeParse(await smallJson(request));
    if (!body.success) return problem(400, "Something is missing: a disk, a program or a title.");
    const { disk, program, title, story, savesNothing, plan } = body.data;
    const folder = join(root, "disks", disk);
    const file = Bun.file(join(folder, "disk.json"));
    if (!(await file.exists())) return problem(404, "That disk isn't here.");
    const stored = (await file.json()) as StoredDisk;
    const programs = stored.programs.filter(({ kind }) => kind === "dos").map(({ path }) => path);
    if (!programs.includes(program)) return problem(400, "That program isn't a DOS program on this disk.");
    const originals = join(folder, "originals");
    if ((await changedOriginals(originals, stored.sums)).length > 0) return problem(409, "The originals have changed since they arrived. Bring the disk again.");
    const id = repairs.start({
      title, story, isPublic: false, savesNothing, plan, programs, disk: (await readDisk(originals)).files,
      config: firstConfig(program), advisor: advisorFor?.(story), memory: memory ?? undefined, afterwards: (id, outcome) => handOver(id, title, story, outcome),
    });
    store.setDisk(id, disk);
    return json({ id }, 201);
  }

  const rounds = box && new Rounds({ box, folder: settings.ATTIC_BOX_FOLDER, repairs, keepDisk, advisorFor, voice, memory, onFailure });
  const isPublicRepair = (id: string) => store.get(id)?.isPublic === true;
  const roundKey = Buffer.from(crypto.randomUUID() + crypto.randomUUID());
  if (rounds) {
    await rm(join(root, ROUND_KEY_FILE), { force: true });
    await writeFile(join(root, ROUND_KEY_FILE), roundKey, { mode: 0o600 });
  }
  function hasRoundKey(request: Request): boolean {
    const given = Buffer.from(request.headers.get(ROUND_KEY_HEADER) ?? "");
    return given.length === roundKey.length && timingSafeEqual(given, roundKey);
  }
  async function startRound(owner: boolean): Promise<Response> {
    if (!rounds) return problem(404, "Box isn't set up here.");
    const { done } = await rounds.start();
    const answer = slowly(done.then((round) => roundsFor(owner, [round], isPublicRepair)[0]));
    return new Response(answer.body, { headers: { ...HEADERS, "cache-control": "no-store", "content-type": "application/json" } });
  }

  /** Families whose computer is being deleted. It must not start again half-way. */
  const leaving = new Set<string>();
  /** The repair itself goes last, so that when a step fails the owner can try again. */
  async function deleteRepair(id: string): Promise<Response> {
    const repair = store.get(id);
    if (!repair) return problem(404, "That repair isn't here.");
    if (repairs.running === id) return problem(409, "This repair is still running. Stop it first.");
    if ((await shelf.list()).some(({ repairId }) => repairId === id)) return problem(409, "This repair is on the public shelf.");
    const family = repair.familyUrl?.split("/").at(-1);
    if (family) {
      leaving.add(family);
      try {
        // An open computer saves its disk every few seconds, which would bring the folder back.
        await live.stop(join(familyFolder(root, family), DISK_FOLDER));
        await workshop.forget(family);
      } finally {
        leaving.delete(family);
      }
    }
    await reportsBeingMade.get(id)?.catch(() => {});
    await rm(reportPath(id), { force: true });
    const from = store.diskOf(id);
    if (from && !from.shared) await rm(join(root, "disks", from.disk), { recursive: true, force: true });
    store.remove(id);
    return json({ kept: !from ? "Attic doesn't know which disk it came from, so a copy of that disk may still be here." : from.shared ? "The disk copy stays, because another repair came from it." : null });
  }

  /** The family gets a machine as soon as it can be used. The page says how much was proved. */
  async function handOver(id: string, title: string, story: string, outcome: Outcome) {
    if (!workshop.canHandOver || (outcome.verdict !== "remembers" && outcome.verdict !== "responds")) return;
    const { url } = await workshop.handOver(familyName(title), { title, config: outcome.setup.config, answers: answersOf(outcome.setup), ...(story && { story }) });
    store.setFamilyUrl(id, url);
  }

  // ---- A visitor's own word ----

  /** Anyone may try one word in a program that has proved it saves. It runs here, like every computer that visitors use. */
  async function tryWord(slug: string, request: Request, who: string): Promise<Response> {
    const visitor = cookieOf(request, VISITOR_COOKIE);
    if (!visitor) return problem(403, "Open Attic's page first, then try again.");
    const body = z.strictObject({ word: Word }).safeParse(await smallJson(request));
    if (!body.success) return problem(400, "Use one word of 3 to 8 letters, from A to Z.");
    const { word } = body.data;
    const about = await shelf.about(slug);
    if (!about) return problem(404, "That program isn't on the shelf.");
    const proof = about.verdict === "remembers" && about.repairId ? store.proof(about.repairId) : null;
    if (!proof || proof.plan.token.letters === "digits") return problem(409, "Attic can't try a word in this program. It hasn't seen it save one.");
    if (word.length > proof.plan.token.length) return problem(422, `This program has room for ${proof.plan.token.length} letters. Pick a shorter word.`);
    const machine = await shelf.repaired(slug);
    if (alreadyThere(word, machine.disk, proof.rounds)) return problem(422, `“${word}” is already somewhere on this disk or on its screens, so finding it would prove nothing. Pick another word.`);

    // Nothing waits from here on, so two requests can't both get past the same check.
    if (words.isBusy(visitor)) return problem(409, "Your last word is still on its way. Wait until it is done.");
    const giveBack = live.borrow();
    const tooMany = !starts.take(who) ? "You started a lot of computers just now. Wait a minute." : !visitsToday.take() ? "Too many computers were started today. You can still watch the recorded repair." : null;
    if (tooMany) {
      giveBack();
      return problem(429, tooMany);
    }
    return json({ id: words.start({ visitor, slug, word, plan: proof.plan, ...machine }, giveBack) }, 202);
  }

  // ---- Voice ----

  async function recordingFrom(request: Request, max: number): Promise<{ audio: Uint8Array<ArrayBuffer>; type: string } | Response> {
    const type = request.headers.get("content-type") ?? "";
    if (!/^audio\/[\w.+-]+(;\s*codecs="?[\w.,-]+"?)?$/.test(type)) return problem(400, "That isn't a recording.");
    const tooLong = () => problem(413, "That recording is too long.");
    if (Number(request.headers.get("content-length") ?? 0) > max) return tooLong();
    // Counted as it arrives, because a request doesn't have to say how long it is.
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const part of request.body ?? []) {
      if ((size += part.length) > max) return tooLong();
      parts.push(part);
    }
    return size === 0 ? problem(400, "The recording is empty.") : { audio: new Uint8Array(Buffer.concat(parts)), type };
  }

  async function listen(request: Request): Promise<Response> {
    if (!voice) return problem(404, NO_VOICE);
    const recording = await recordingFrom(request, MAX_RECORDING);
    return recording instanceof Response ? recording : json({ text: await voice.listen(recording.audio, recording.type) });
  }

  /** Anyone may say their word. Only the word goes back, never the rest of what was heard. */
  async function hearWord(request: Request, who: string): Promise<Response> {
    if (!voice) return problem(404, NO_VOICE);
    if (!cookieOf(request, VISITOR_COOKIE)) return problem(403, "Open Attic's page first, then try again.");
    const recording = await recordingFrom(request, MAX_SPOKEN_WORD);
    if (recording instanceof Response) return recording;
    if (!wordsSaid.take(who)) return problem(429, "You said a lot of words just now. Type this one.");
    if (!wordsSaidToday.take()) return problem(429, "Too many words were said today. Type yours.");
    try {
      return json({ text: wordIn(await voice.listen(recording.audio, recording.type)) });
    } catch (error) {
      wordsSaidToday.giveBack();
      throw error;
    }
  }

  const reportPath = (id: string) => join(root, "reports", `${id}.mp3`);
  const reportsBeingMade = new Map<string, Promise<unknown>>();
  /** Read out once, then kept, so many listeners cost no more than one. */
  async function spokenReport(repair: RepairRow): Promise<Response> {
    if (!voice || !repair.finishedAt) return problem(404, "There is no spoken report.");
    const path = reportPath(repair.id);
    if (!(await Bun.file(path).exists())) {
      const making = reportsBeingMade.get(repair.id) ?? voice.speak(reportFor(repair, store.attempts(repair.id))).then((audio) => Bun.write(path, audio)).finally(() => reportsBeingMade.delete(repair.id));
      reportsBeingMade.set(repair.id, making);
      await making;
    }
    // A new Bun.file, because the one above remembers that there was nothing.
    return new Response(Bun.file(path), { headers: { ...HEADERS, "content-type": "audio/mpeg", "cache-control": repair.isPublic ? "public, max-age=3600" : "no-store" } });
  }

  /** The small picture in the list of repairs. */
  function keptScreen(repair: RepairRow): Response {
    const screen = store.keptScreen(repair.id);
    if (!screen) return problem(404, "No picture was kept.");
    return new Response(Buffer.from(screen.png, "base64"), { headers: { ...HEADERS, "content-type": "image/png", "cache-control": repair.isPublic && repair.finishedAt ? "public, max-age=3600" : "no-store" } });
  }

  // ---- Live updates ----

  function follow(id: string, request: Request, who: string): Response {
    const open = listening.get(who) ?? 0;
    if (open >= 6) return problem(429, "Too many pages are open.");
    listening.set(who, open + 1);
    let stop = () => {};
    const body = new ReadableStream<string>({
      start(controller) {
        const send = (event: RepairEvent) => controller.enqueue(`data: ${JSON.stringify(event)}\n\n`);
        // Subscribe first, then send the past, so nothing falls in between. The page ignores a number it already has.
        const unwatch = repairs.watch(id, send);
        for (const attempt of store.attempts(id)) send({ type: "attempt", attempt });
        const repair = store.get(id)!;
        if (repair.finishedAt) send({ type: "finished", repair });
        const beat = setInterval(() => controller.enqueue(": still here\n\n"), 15_000);
        stop = () => {
          stop = () => {};
          clearInterval(beat);
          unwatch();
          const left = listening.get(who)! - 1;
          if (left > 0) listening.set(who, left);
          else listening.delete(who);
        };
        request.signal.addEventListener("abort", () => {
          stop();
          try {
            controller.close();
          } catch {} // Already closed by the browser.
        });
      },
      cancel: () => stop(),
    });
    return new Response(body, { headers: { ...HEADERS, "content-type": "text/event-stream", "cache-control": "no-store", "x-accel-buffering": "no" } });
  }

  // ---- The live machine ----

  /** The long random name is the key to this machine. A wrong one says nothing about what exists. */
  async function familyMachine(name: string): Promise<{ folder: string; recipe: Recipe } | null> {
    if (settings.ATTIC_ROLE === "desk" || !FAMILY_NAME.test(name) || leaving.has(name)) return null;
    const folder = familyFolder(root, name);
    const file = Bun.file(join(folder, RECIPE_FILE));
    return (await file.exists()) ? { folder: join(folder, DISK_FOLDER), recipe: Recipe.parse(await file.json()) as Recipe } : null;
  }

  function takeHome({ path, contents }: DiskFile, asCsv: boolean): Response {
    const name = path.split("/").at(-1)!.replace(/[^\w.$~!#%&()@^{}-]/g, "_");
    return new Response(asCsv ? dbfToCsv(contents) : (contents as BodyInit), {
      headers: { ...HEADERS, "cache-control": "no-store", "content-type": asCsv ? "text/csv; charset=utf-8" : "application/octet-stream", "content-disposition": `attachment; filename="${asCsv ? name.replace(/\.\w+$/, ".csv") : name}"` },
    });
  }

  async function sendHome(name: string): Promise<Response> {
    const machine = await familyMachine(name);
    return machine ? toBoxFrom(name, machine.recipe.title, machine.folder) : problem(404, "There is no machine at this link.");
  }

  /** The disk as it was brought, for the owner to keep somewhere safe. On Fly.io this works where the family's button can't: the Desk has the connector. */
  async function sendOriginals(id: string): Promise<Response> {
    const repair = store.get(id);
    const from = store.diskOf(id);
    return repair && from ? toBoxFrom(id, repair.title, join(root, "disks", from.disk, "originals")) : problem(404, "Attic doesn't have the disk of this repair.");
  }

  async function toBoxFrom(name: string, title: string, folder: string): Promise<Response> {
    if (!box) return problem(404, "Box isn't set up here. You can still download the files.");
    if (sending.has(name)) return problem(409, "The files are on their way already.");
    sending.add(name);
    let work: ReturnType<Awaited<ReturnType<typeof sendToBox>>> | undefined;
    try {
      const { files } = await readDisk(folder);
      if (!toBox.take(name)) return problem(429, "The files were sent to Box many times just now. Wait an hour.");
      work = (await sendToBox(box, title, files))();
      return new Response(slowly(work).body, { headers: { ...HEADERS, "cache-control": "no-store", "content-type": "application/json" } });
    } finally {
      if (work) work.finally(() => sending.delete(name)).catch(onFailure);
      else sending.delete(name);
    }
  }

  async function seatFor(url: URL, request: Request, who: string): Promise<Seat | Response> {
    const keys = new RateLimit(MAX_KEYS_PER_SECOND, 1_000);
    const family = url.searchParams.get("family");
    if (family !== null) {
      const machine = await familyMachine(family);
      return machine ? { ...machine, limitMs: FAMILY_LIMIT_MS, who: family, keys } : problem(404, "There is no machine at this link.");
    }
    const visitor = cookieOf(request, VISITOR_COOKIE);
    const slug = url.searchParams.get("shelf") ?? "";
    if (!visitor || !(await shelf.about(slug))) return problem(404, "That program isn't on the shelf.");
    const { folder, recipe } = (await shelf.visit(slug, visitor)) ?? {};
    if (!folder || !recipe) return problem(404, "That program isn't on the shelf.");
    // A browser can't read why a live connection was turned down, so this one is opened and then told.
    const overLimit = !live.has(folder) && (!starts.take(who) || !visitsToday.take());
    return { folder, recipe, limitMs: VISIT_LIMIT_MS, who: visitor, keys, overLimit };
  }

  const sameSite = (request: Request, url: URL) => {
    const origin = request.headers.get("origin");
    return origin !== null && URL.canParse(origin) && new URL(origin).host === (request.headers.get("host") ?? url.host);
  };

  async function api(request: Request, url: URL, server: Server<Seat>): Promise<Response | undefined> {
    const who = addressOf(request, server);
    const path = url.pathname;
    const route = `${request.method} ${path}`;
    if (route === "GET /api/health") return json({ ok: true, role: settings.ATTIC_ROLE, machines: live.running, repairing: repairs.running !== null });
    if (!reads.take(who)) return problem(429, "That was a lot of requests. Wait a minute.");

    if (route === "GET /api/live") {
      if (!sameSite(request, url)) return problem(403, "This page may not use the computers here.");
      const seat = await seatFor(url, request, who);
      if (seat instanceof Response) return seat;
      if (server.upgrade(request, { data: seat })) return undefined;
      return seat.overLimit ? problem(429, "Too many computers were started today. You can still watch the recorded repair.") : problem(426, "A live connection is needed.");
    }
    if (request.method !== "GET" && !sameSite(request, url)) return problem(403, "This page may not do that.");

    if (route === "GET /api/settings") {
      const headers: Record<string, string> = cookieOf(request, VISITOR_COOKIE) ? {} : { "set-cookie": newCookie(VISITOR_COOKIE, crypto.randomUUID(), DAY_S) };
      return json({ ...publicSettings, voice: Boolean(voice), box: Boolean(box), role: settings.ATTIC_ROLE, limits: publicLimits(settings) }, 200, headers);
    }
    if (route === "GET /api/shelf") return json(await shelf.list());
    if (route === "GET /api/results") return json(evaluation);
    const slug = path.match(/^\/api\/shelf\/([a-z0-9-]+)\/word$/)?.[1];
    if (slug && request.method === "POST") return tryWord(slug, request, who);
    if (route === "POST /api/shelf/hear-word") return hearWord(request, who);
    const wordId = path.match(/^\/api\/words\/([a-f0-9-]{36})$/)?.[1];
    if (wordId && request.method === "GET") {
      const run = words.get(wordId, cookieOf(request, VISITOR_COOKIE));
      return run ? json(run) : problem(404, "That try isn't here. Attic forgets a word after ten minutes.");
    }
    if (route === "POST /api/family/box") return sendHome(url.searchParams.get("name") ?? "");
    if (request.method === "GET" && /^\/api\/family(\/files?)?$/.test(path)) {
      const machine = await familyMachine(url.searchParams.get("name") ?? "");
      if (!machine) return problem(404, "There is no machine at this link.");
      if (path === "/api/family") return json({ title: machine.recipe.title, story: machine.recipe.story ?? null });
      const { files } = await readDisk(machine.folder);
      if (path.endsWith("files")) return json(files.map(({ path, contents }) => ({ path, size: contents.length, table: /\.dbf$/i.test(path) })));
      // Looked up in the list of what is on the disk, so no path can lead anywhere else.
      const file = files.find((each) => each.path === url.searchParams.get("path"));
      return file ? takeHome(file, url.searchParams.get("as") === "csv") : problem(404, "That file isn't on this disk.");
    }

    const [, id, action] = path.match(/^\/api\/repairs\/([a-f0-9-]{36})(?:\/(events|stop|report|screen|box))?$/) ?? [];
    if (id && request.method === "GET" && action !== "stop" && action !== "box") {
      const repair = await mayRead(id, request);
      if (!repair) return problem(404, "That repair isn't here.");
      if (action === "report") return spokenReport(repair);
      if (action === "screen") return keptScreen(repair);
      return action === "events" ? follow(id, request, who) : json({ repair, attempts: store.attempts(id) });
    }

    if (route === "DELETE /api/session") {
      sessions.delete(cookieOf(request, OWNER_COOKIE) ?? "");
      return json({}, 200, { "set-cookie": newCookie(OWNER_COOKIE, "", 0) });
    }

    const owner = await isOwner(request);
    if (route === "GET /api/repairs") return json(store.list().filter((repair) => owner || repair.isPublic).map((repair) => (owner ? repair : { ...repair, familyUrl: null })));
    if (route === "GET /api/box/rounds") return json({ running: rounds?.running ?? false, ...(owner && { folder: settings.ATTIC_BOX_FOLDER }), rounds: roundsFor(owner, store.rounds(), isPublicRepair) });
    if (route === "POST /api/box/round" && (owner || hasRoundKey(request))) return startRound(owner);
    if (!owner) return problem(path.startsWith("/api/") ? 401 : 404, "Only the owner can do this. Sign in first.");
    if (route === "POST /api/session") {
      // Sign-in tokens last a minute. This keeps the repair page open for longer than that.
      for (const [id, end] of sessions) if (end < Date.now()) sessions.delete(id);
      const id = crypto.randomUUID();
      sessions.set(id, Date.now() + OWNER_S * 1000);
      return json({}, 200, { "set-cookie": newCookie(OWNER_COOKIE, id, OWNER_S) });
    }
    if (route === "GET /api/owner") return json({ running: repairs.running });
    if (route === "POST /api/disks") return bringDisk(request);
    if (route === "POST /api/repairs") return startRepair(request);
    if (route === "POST /api/listen") return listen(request);
    if (id && action === "stop" && request.method === "POST") return repairs.stop(id) ? json({}) : problem(409, "That repair isn't running.");
    if (id && action === "box" && request.method === "POST") return sendOriginals(id);
    if (id && !action && request.method === "DELETE") return deleteRepair(id);
    return problem(404, "There is nothing here.");
  }

  const server = Bun.serve<Seat>({
    port: settings.PORT,
    hostname: "0.0.0.0",
    development: false,
    maxRequestBodySize: MAX_BYTES + 10 * 1024 * 1024,
    // Live updates are quiet for up to 15 seconds.
    idleTimeout: 60,
    async fetch(request, server) {
      const url = new URL(request.url);
      if (settings.ATTIC_ROLE === "bench") {
        // The Bench has no pages, no visitors and no owner. It does only what the Desk asks.
        try {
          return (await benchApi(request, url.pathname, workshop, root)) ?? problem(404, "There is nothing here.");
        } catch (error) {
          onFailure(error);
          return problem(error instanceof z.ZodError || error instanceof Refused ? 400 : 500, "The Bench could not do that.");
        }
      }
      if (url.pathname.startsWith("/api/")) {
        try {
          const answer = await api(request, url, server);
          // Only finished answers. One that is still being written keeps its connection open by being sent bit by bit.
          if (!answer || request.method !== "GET" || !takesPacked(request) || answer.headers.get("content-type")?.split(";")[0] !== "application/json") return answer;
          answer.headers.set("content-encoding", "gzip");
          answer.headers.set("vary", "accept-encoding");
          return new Response(Bun.gzipSync(await answer.arrayBuffer()), answer);
        } catch (error) {
          if (error instanceof Refused) return problem(422, error.message);
          if (error instanceof Busy) return problem(409, error.message);
          if (error instanceof Full) return problem(503, "All computers are in use. Try again in a minute.");
          if (error instanceof BoxFailed) {
            onFailure(error);
            return problem(502, url.pathname === "/api/box/round" ? "Box didn't answer, so the round didn't start." : "Box didn't answer, so nothing was sent. You can still download the files.");
          }
          if (error instanceof VoiceFailed) {
            onFailure(error);
            return problem(502, "The voice service didn't answer. Typing always works.");
          }
          onFailure(error);
          return problem(500, "Something broke on our side. It has been written down.");
        }
      }
      if (request.method !== "GET" && request.method !== "HEAD") return problem(405, "That can't be done here.");
      // Any other address is a page, and the page itself decides what to show.
      const path = page?.has(url.pathname) || /\.\w+$/.test(url.pathname) ? url.pathname : "/";
      const file = (takesPacked(request) && page?.get(packed(path))) || page?.get(path);
      return file?.clone() ?? problem(404, "There is nothing here.");
    },
    websocket: {
      maxPayloadLength: 2_048,
      idleTimeout: 120,
      // A slow phone gets fewer pictures instead of a growing queue.
      backpressureLimit: 1024 * 1024,
      open(socket) {
        const { folder, recipe, limitMs, who } = socket.data;
        if (socket.data.overLimit) {
          socket.send(JSON.stringify({ type: "over", reason: "limit" }));
          return socket.close(1013, "limit");
        }
        // One computer for each visitor, so opening another program closes the first. A family may use several screens at once.
        if (!folder.startsWith(join(root, "family"))) {
          const before = seats.get(who);
          if (before && before.data.folder !== folder) before.close(4001, "opened elsewhere");
          seats.set(who, socket);
        }
        const send = (message: object) => socket.send(JSON.stringify(message));
        const watcher: Watcher = {
          picture: ({ png, ...rest }) => {
            if ((socket.data.behind = socket.getBufferedAmount() > 256 * 1024)) return;
            send({ type: "picture", ...rest });
            socket.send(png);
          },
          saved: () => send({ type: "saved" }),
          over: (reason) => {
            send({ type: "over", reason });
            socket.close(1000, "over");
          },
        };
        try {
          socket.data.machine = live.join(folder, recipe, limitMs, watcher);
          socket.data.watcher = watcher;
          send({ type: "hello", title: recipe.title, limitMs, leftMs: socket.data.machine.leftMs });
        } catch (error) {
          if (!(error instanceof Full)) onFailure(error);
          send({ type: "over", reason: "full" });
          socket.close(1013, "full");
        }
      },
      message(socket, raw) {
        const { machine, keys, who } = socket.data;
        if (!machine || typeof raw !== "string" || !keys.take(who)) return;
        let body: unknown;
        try {
          body = JSON.parse(raw);
        } catch {
          return;
        }
        const message = LiveMessage.safeParse(body);
        if (!message.success) return;
        if (message.data.type === "hold") machine.hold(message.data.key, message.data.down);
        else machine.press(message.data);
      },
      drain(socket) {
        // Pictures were skipped while the line was full. Show how things are now.
        if (socket.data.behind) socket.data.machine?.showTo(socket.data.watcher!);
      },
      close(socket) {
        const { machine, watcher, who } = socket.data;
        if (seats.get(who) === socket) seats.delete(who);
        if (watcher) machine?.leave(watcher);
      },
    },
  });

  return {
    server, repairs, shelf, live,
    async stop() {
      clearInterval(tidy);
      rounds?.stop();
      if (repairs.running) repairs.stop(repairs.running);
      await live.stopAll();
      await words.finished();
      await repairs.finished();
      await rounds?.finished();
      await server.stop(true);
      store.close();
    },
  };
}

async function smallJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_JSON) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const cookieOf = (request: Request, name: string) => new Bun.CookieMap(request.headers.get("cookie") ?? "").get(name);

/** A readable start and a long random end, which nobody can guess. */
export function familyName(title: string): string {
  const start = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 20);
  return `${start || "machine"}-${crypto.randomUUID().replaceAll("-", "")}`;
}
