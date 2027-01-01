import { z } from "zod";
import { freeProgram } from "../../corpus/index";
import type { Disk as WholeDisk } from "../engine/disk";
import { homeConf } from "../engine/config";
import { type Box, BoxFailed, type BoxFile, type BoxItem, clean, flatName, newFolder, ROOT, sha1Of, stamp } from "../export/box";
import { dbfToCsv } from "../export/dbf";
import { endingFor, isResult, isUsable, LISTEN, MENDED_DISK, README, readme, type Recording, SETTINGS } from "../export/readme";
import { writeZip } from "../export/zip";
import { type Disk, intake, MAX_BYTES, MAX_FILES, Refused } from "../intake";
import { LIMITS, type RepairOptions } from "../repair/loop";
import type { Memory } from "../repair/memory";
import { type Change, type DiskFile, firstConfig, isDosPath, type Verdict } from "../types";
import { MAX_RECORDING, type Voice } from "../voice/deepgram";
import { reportFor } from "../voice/report";
import { isDiskChange } from "../workshop";
import { Busy, type Repairs } from "./repairs";

/** One disk of a round, as it is kept on the Desk. Only `roundsFor` decides what others see. */
export type RoundDisk = {
  /** Names in the owner's Box. */
  from: string;
  folder: string | null;
  title: string;
  files: number;
  verdict: Verdict | null;
  attempts: number;
  repairId: string | null;
  writtenBack: string[];
  /** Box gave the same fingerprint at the end. Null when Attic could not ask any more. */
  originalsUnchanged: boolean | null;
  problem: string | null;
};
export type Round = { id: string; startedAt: number; tookMs: number; /** How many are left for the next round. */ waiting: number; /** Why it ended early. Never a name. */ problem: string | null; disks: RoundDisk[] };

export type RoundsOptions = {
  box: Box;
  /** The name of the folder that the owner drops disks into. */
  folder: string;
  repairs: Repairs;
  /** Keeps the originals on the Desk and returns their id. */
  keepDisk(disk: Disk): Promise<string>;
  advisorFor?(story: string): RepairOptions["advisor"];
  /** Writes down what the family says in a recording next to a disk. */
  voice?: Voice | null;
  memory?: Memory | null;
  onFailure(error: unknown): void;
};

/** Each one can take 8 minutes, and a Sprite costs money for as long as it is awake. */
const DISKS_PER_ROUND = 2;
const LIMITS_IN_ROUND = { ...LIMITS, minutes: 8 };
const ROUND_MS = 30 * 60_000;
const MAX_FOLDERS = 200;
/** A disk that fails again and again would cost a repair every night. */
const MAX_TRIES = 3;
const AGAIN = `Attic tries the same disk ${MAX_TRIES} times at most.`;
const NOTE = "attic-note.json";
const Note = z.object({ attic: z.literal(1), source: z.string().max(100), print: z.string().max(100) });
const MAX_NOTE = 10_000;
const SOUNDS: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg", webm: "audio/webm", aac: "audio/aac", flac: "audio/flac" };
/** As much as the owner could have typed. */
const MAX_STORY = 2_000;

type Placed = { path: string; file: BoxFile };
/** A disk in the folder: one file, or a folder of loose files. `print` changes when anything in it does, or in the recordings that belong to it. */
type Found = { item: BoxItem; source: string; print: string; files: Placed[]; recordings: Placed[]; tooMany: boolean };
type Home = { id: string; todo: Found[] };

/** Looks in the owner's Box folder, repairs what is new there, and puts the results next to it. */
export class Rounds {
  private stopping: AbortController | null = null;
  private work: Promise<unknown> = Promise.resolve();

  constructor(private readonly options: RoundsOptions) {}

  get running() {
    return this.stopping !== null;
  }

  /** Resolves once Box has answered with the list, so that a Box that is down is known at once. `done` never fails. */
  async start(): Promise<{ done: Promise<Round> }> {
    if (this.stopping) throw new Busy("A Box round is running already.");
    if (this.options.repairs.running) throw new Busy("A repair is running. Wait for it, or stop it first.");
    const stopping = (this.stopping = new AbortController());
    const signal = AbortSignal.any([stopping.signal, AbortSignal.timeout(ROUND_MS)]);
    const startedAt = Date.now();
    const looking = this.look(signal);
    // Kept at once, so that stopping the app waits for this too.
    const done = looking.then((home) => this.run(home, startedAt, signal)).finally(() => (this.stopping = null));
    this.work = done.catch(() => {});
    await looking.catch(() => done);
    return { done };
  }

  stop() {
    this.stopping?.abort();
  }

  async finished() {
    await this.work;
  }

  // ---- What is new in the folder ----

  private async look(signal: AbortSignal): Promise<Home> {
    const { box, folder, repairs: { store } } = this.options;
    const id = (await box.list(ROOT, signal)).find(({ type, name }) => type === "folder" && name.toLowerCase() === folder.toLowerCase())?.id ?? (await box.makeFolder(folder, signal));
    if (!id) throw new BoxFailed("Box has something else with the folder's name");
    const items = await box.list(id, signal);
    const all: Found[] = [];
    for (const item of items) {
      const found = await this.found(item, items, signal);
      if (found) all.push(found);
    }
    const triesOf = ({ source, print }: Found) => store.boxDisk(source, print).tries;
    const isNew = (found: Found) => !store.boxDisk(found.source, found.print).done && triesOf(found) < MAX_TRIES;
    // A new Sprite has an empty log, so the notes in Box say what was done before.
    // ponytail: reads every note again whenever something is new. Remember the folders that were read if there are ever hundreds.
    if (all.some(isNew)) for (const item of items) if (item.type === "folder" && isResult(item.name)) await this.readNote(item.id, signal);
    // What failed before waits behind what was never tried, so one bad disk can't block the others.
    const todo = all.filter(isNew).sort((a, b) => triesOf(a) - triesOf(b));
    return { id, todo };
  }

  private async readNote(folder: string, signal: AbortSignal) {
    const { box, repairs: { store } } = this.options;
    const file = (await box.list(folder, signal)).find(({ type, name }) => type === "file" && name === NOTE);
    if (file?.type !== "file" || file.size > MAX_NOTE) return;
    const note = Note.safeParse(readJson(new TextDecoder().decode(await box.download(file, signal))));
    if (note.success) store.setBoxDisk(note.data.source, note.data.print, { tries: 0, done: true });
  }

  /** Null for anything that isn't a disk, and for a folder with nothing in it yet. */
  private async found(item: BoxItem, around: BoxItem[], signal: AbortSignal): Promise<Found | null> {
    const source = `${item.type}:${item.id}`;
    if (item.type === "file") {
      if (!/\.(?:zip|img|ima|flp|dsk|vfd)$/i.test(item.name)) return null;
      const name = stem(item).toLowerCase();
      const recordings = around.filter((each) => each.type === "file").filter((each) => typeOf(each.name) && stem(each).toLowerCase() === name).map((file) => ({ path: file.name, file })).sort(byPath);
      // Without a recording it is the same as before there were any, so nothing that is done is done again.
      const print = recordings.length > 0 ? sha1Of(JSON.stringify([item.sha1, ...recordings.map(({ file }) => [file.id, file.sha1])])) : item.sha1;
      return { item, source, print, files: [{ path: item.name, file: item }], recordings, tooMany: false };
    }
    if (isResult(item.name)) return null;
    const all: Placed[] = [];
    const folders = [{ id: item.id, path: "" }];
    // The list grows while it is read.
    for (const { id, path } of folders) {
      if (all.length > MAX_FILES || folders.length > MAX_FOLDERS) break;
      for (const each of await this.options.box.list(id, signal)) {
        if (each.type === "folder") folders.push({ id: each.id, path: `${path}${each.name}/` });
        else all.push({ path: path + each.name, file: each });
      }
    }
    const [files, recordings] = [all.filter(({ file }) => !isRecording(file)), all.filter(({ file }) => isRecording(file)).sort(byPath)];
    if (files.length === 0) return null;
    const print = sha1Of(JSON.stringify(all.map(({ path, file }) => [path, file.id, file.sha1]).sort()));
    return { item, source, print, files, recordings, tooMany: all.length > MAX_FILES || folders.length > MAX_FOLDERS };
  }

  private async isUnchanged(home: string, { item, print }: Found, signal: AbortSignal): Promise<boolean> {
    const around = await this.options.box.list(home, signal);
    const now = around.find(({ type, id }) => type === item.type && id === item.id);
    return now !== undefined && (await this.found(now, around, signal))?.print === print;
  }

  // ---- The round itself ----

  private async run({ id: home, todo }: Home, startedAt: number, signal: AbortSignal): Promise<Round> {
    const { repairs: { store }, onFailure } = this.options;
    const round: Round = { id: crypto.randomUUID(), startedAt, tookMs: 0, waiting: 0, problem: null, disks: [] };
    let done = 0;
    for (const found of todo.slice(0, DISKS_PER_ROUND)) {
      const record: RoundDisk = {
        from: found.item.name, folder: null, title: titleOf(found.item), files: found.files.length, verdict: null, attempts: 0, repairId: null, writtenBack: [], originalsUnchanged: null, problem: null,
      };
      round.disks.push(record);
      const { tries } = store.boxDisk(found.source, found.print);
      try {
        if (await this.mend(home, found, record, signal)) {
          store.setBoxDisk(found.source, found.print, { tries, done: true });
          done++;
        } else if (!signal.aborted) store.setBoxDisk(found.source, found.print, { tries: tries + 1, done: false });
        if (signal.aborted) throw signal.reason;
      } catch (error) {
        round.problem = signal.aborted ? "The round was stopped before it ended. The next round goes on from here."
          : error instanceof BoxFailed ? `Box stopped answering. ${AGAIN}`
          : error instanceof Busy ? "Another repair was started, so the round made way for it. The next round goes on from here."
          : `Something broke on our side. ${AGAIN}`;
        if (!signal.aborted && !(error instanceof Busy)) {
          store.setBoxDisk(found.source, found.print, { tries: tries + 1, done: false });
          onFailure(error);
        }
        break;
      }
    }
    round.waiting = todo.length - done;
    round.tookMs = Date.now() - startedAt;
    store.keepRound(round);
    return round;
  }

  /** Fills the record on the way, so that it is right however far this gets. True when the result is whole in Box. */
  private async mend(home: string, found: Found, record: RoundDisk, signal: AbortSignal): Promise<boolean> {
    const { box, voice, repairs: { store }, onFailure } = this.options;
    let disk: Disk | null = null;
    const [said, ...others] = found.recordings;
    let recording: Recording | null = said ? { name: said.path, others: others.length, heard: "", isCut: false, problem: "the disk itself could not be opened" } : null;
    try {
      disk = await this.bring(found, signal);
      record.files = disk.files.length;
      if (recording) recording = { ...recording, problem: null, ...(await this.listen(said!.file, signal)) };
      const id = await this.repair(disk, recording, record, signal);
      const { verdict, stopped } = store.get(id)!;
      if (stopped === null || ["failed", "interrupted", "stopped by the owner"].includes(stopped)) {
        record.problem = `The repair was cut short, so nothing was written back. ${AGAIN}`;
        return false;
      }
      record.verdict = verdict;
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      record.problem = error.message;
    }

    const repair = record.repairId ? store.get(record.repairId) : null;
    const attempts = record.repairId ? store.attempts(record.repairId) : [];
    const spreadsheets: { name: string; contents: string }[] = [];
    const unreadable: string[] = [];
    for (const { path, contents } of disk?.files ?? []) {
      if (!/\.dbf$/i.test(path)) continue;
      try {
        spreadsheets.push({ name: `${flatName(path)}.csv`, contents: dbfToCsv(contents) });
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        unreadable.push(path);
      }
    }
    const originalsUnchanged = await this.isUnchanged(home, found, signal);

    const name = `${clean(stem(found.item)).slice(0, 150).trim() || "Old disk"} - ${endingFor(repair)}`;
    const folder = await newFolder(box, name, `${name} ${stamp(new Date()).join(" ")}`, signal, home);
    record.folder = folder.name;
    const put = async (name: string, contents: Uint8Array | string) => {
      await box.upload(folder.id, name, contents, signal);
      record.writtenBack.push(name);
    };
    let isSpoken = false;
    if (recording && voice && repair) {
      try {
        await put(LISTEN, await voice.speak(reportFor(repair, attempts), signal));
        isSpoken = true;
      } catch (error) {
        // The same is in the written report, so this may fail.
        signal.throwIfAborted();
        onFailure(error);
      }
    }
    await put(README, readme({
      from: found.item.name, problem: record.problem, recording, isSpoken, repair, attempts, spreadsheets: spreadsheets.map(({ name }) => name), unreadable, leftOut: disk?.leftOut ?? [], originalsUnchanged,
    }));
    if (disk && isUsable(repair)) {
      await put(MENDED_DISK, writeZip(mendedDisk(disk.files, repair!.setup!.changes)));
      await put(SETTINGS, homeConf(repair!.setup!.config));
    }
    for (const { name, contents } of spreadsheets) await put(name, contents);

    record.originalsUnchanged = await this.isUnchanged(home, found, signal);
    // The note goes last. A folder without one was cut short, and its disk is done again.
    await put(NOTE, JSON.stringify({
      attic: 1, source: found.source, print: found.print, at: new Date().toISOString(), verdict: record.verdict, attempts: record.attempts, originalsUnchanged: record.originalsUnchanged,
    }, null, 2));
    return true;
  }

  private async bring({ files, tooMany }: Found, signal: AbortSignal): Promise<Disk> {
    if (tooMany) throw new Refused("There are too many files.");
    // Asked of Box first, so nothing huge is ever fetched.
    if (files.reduce((sum, { file }) => sum + file.size, 0) > MAX_BYTES) throw new Refused(`This is too big. The limit is ${MAX_BYTES / 1024 / 1024} MB.`);
    const raw: DiskFile[] = [];
    for (const { path, file } of files) raw.push({ path, contents: await this.options.box.download(file, signal) });
    return intake(raw);
  }

  /** What the family says about the disk. It is only a hint, so whatever goes wrong here, the repair goes on. */
  private async listen(file: BoxFile, signal: AbortSignal): Promise<Partial<Recording>> {
    const { box, voice, onFailure } = this.options;
    if (!voice) return { problem: "voice isn't set up on this Attic" };
    // Asked of Box first, so nothing huge is ever fetched.
    if (file.size > MAX_RECORDING) return { problem: `it is bigger than ${MAX_RECORDING / 1024 / 1024} MB` };
    try {
      const heard = (await voice.listen(new Uint8Array(await box.download(file, signal)), typeOf(file.name)!, signal)).replace(/\s+/g, " ").trim();
      return heard ? { heard: heard.slice(0, MAX_STORY), isCut: heard.length > MAX_STORY } : { problem: "no words were heard in it" };
    } catch (error) {
      signal.throwIfAborted();
      onFailure(error);
      return { problem: error instanceof BoxFailed ? "Box didn't hand it over" : "the voice service didn't answer" };
    }
  }

  private async repair(disk: Disk, recording: Recording | null, record: RoundDisk, signal: AbortSignal): Promise<string> {
    const { repairs, keepDisk, advisorFor, memory } = this.options;
    const programs = disk.programs.filter(({ kind }) => kind === "dos").map(({ path }) => path);
    // A file that was left out may be the family's own, so then this isn't the free program any more.
    const free = disk.leftOut.length === 0 ? await freeProgram(disk.files) : null;
    const program = free && programs.includes(free.program) ? free.program : disk.main;
    if (!program) throw new Refused("There is no DOS program on this disk.");
    if (free) record.title = free.title;
    signal.throwIfAborted();
    // Before the copy is made, so that no copy stays behind without a repair.
    if (repairs.running) throw new Busy("Another repair is running.");
    const kept = await keepDisk(disk);
    const story = recording?.heard ?? "";
    const id = repairs.start({
      // With a recording it is private, even a free program. The model hears the story too, and its reasons could repeat it to everybody.
      title: record.title, story, isPublic: free?.exact === true && !recording, savesNothing: free?.savesNothing ?? false, plan: free?.plan, programs, disk: disk.files,
      config: firstConfig(program), advisor: advisorFor?.(story), memory: memory ?? undefined, limits: LIMITS_IN_ROUND,
    });
    repairs.store.setDisk(id, kept);
    record.repairId = id;
    const stop = () => repairs.stop(id);
    signal.addEventListener("abort", stop);
    // It may have been stopped while the copy was made.
    if (signal.aborted) stop();
    await repairs.finished();
    signal.removeEventListener("abort", stop);
    record.attempts = repairs.store.attempts(id).length;
    return id;
  }
}

/**
 * What a visitor may read, or the owner. A visitor sees a disk only when every file on it is the very one of a free
 * program on our list, which is what makes its repair public. Everything else is a number to them.
 */
export function roundsFor(owner: boolean, rounds: Round[], isPublic: (repairId: string) => boolean) {
  return rounds.map(({ id, startedAt, tookMs, waiting, problem, disks }) => {
    const all = disks.map((disk) => ({ ...disk, isPublic: disk.repairId !== null && isPublic(disk.repairId) }));
    const shown = all.filter((disk) => disk.isPublic);
    const round = { id, startedAt, tookMs, waiting, problem, privateDisks: all.length - shown.length };
    if (owner) return { ...round, disks: all };
    return { ...round, disks: shown.map(({ title, files, verdict, attempts, repairId, writtenBack, originalsUnchanged }) => ({ title, files, verdict, attempts, repairId, writtenBack, originalsUnchanged })) };
  });
}

/** The disk as it was when the repair ended: the originals, and every change that was kept. No test records are on it. */
export function mendedDisk(originals: DiskFile[], changes: Change[]): WholeDisk {
  const disk: WholeDisk = { files: [...originals], folders: [] };
  for (const change of changes.filter(isDiskChange)) {
    if (change.kind === "makeFolder") disk.folders.push(change.path);
    else disk.files.push({ path: change.to, contents: disk.files.find(({ path }) => path === change.from)!.contents });
  }
  return disk;
}

const stem = ({ type, name }: BoxItem) => (type === "file" ? name.replace(/\.\w+$/, "") : name);
const byPath = (a: Placed, b: Placed) => (a.path < b.path ? -1 : 1);
const typeOf = (name: string): string | undefined => SOUNDS[name.match(/\.(\w+)$/)?.[1]!.toLowerCase() ?? ""];
/** Old programs have .WAV sounds of their own. One with a DOS name stays on the disk, or the program could miss it. */
const isRecording = ({ name }: BoxFile) => typeOf(name) !== undefined && !(/\.wav$/i.test(name) && isDosPath(name.toUpperCase()));
const titleOf = (item: BoxItem) => clean(stem(item)).slice(0, 80).trim() || "Old disk";

function readJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
