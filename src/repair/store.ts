import { Database } from "bun:sqlite";
import type { Round } from "../server/rounds";
import type { ScreenShot, Verdict } from "../types";
import type { Attempt, Outcome, Setup, StopReason } from "./loop";
import { restingScreen } from "./words";

export type RepairRow = {
  id: string;
  title: string;
  /** What the owner remembers, in their own words. */
  story: string;
  /** Anyone may see it. Only true for freeware and for our own programs, never for what the owner brought. */
  isPublic: boolean;
  startedAt: number;
  finishedAt: number | null;
  verdict: Verdict | null;
  stopped: StopReason | "interrupted" | "failed" | null;
  /** Why the model had nothing more to suggest, in its own words. */
  lastWord: string | null;
  setup: Setup | null;
  familyUrl: string | null;
};
/** One repair in the list. Its screen is fetched on its own, because pictures would make a long list heavy. */
export type RepairSummary = Omit<RepairRow, "setup" | "lastWord"> & { attempts: number; rolledBack: number; hasScreen: boolean };
type Stored = Omit<RepairRow, "setup" | "isPublic"> & { setup: string | null; isPublic: number; disk: string | null };

/** The attempt log. It lives on the Desk, because a restore wipes the Bench. */
export class RepairStore {
  private readonly db: Database;

  constructor(path: string) {
    this.db = new Database(path, { create: true, strict: true });
    this.db.run("PRAGMA journal_mode = WAL");
    this.db.run(`CREATE TABLE IF NOT EXISTS repairs (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, story TEXT NOT NULL, isPublic INTEGER NOT NULL, startedAt INTEGER NOT NULL, finishedAt INTEGER,
      verdict TEXT, stopped TEXT, setup TEXT, familyUrl TEXT, disk TEXT, lastWord TEXT)`);
    // Logs from before these were written down.
    for (const column of ["disk", "lastWord"]) {
      if (!this.db.query("SELECT 1 FROM pragma_table_info('repairs') WHERE name = ?").get(column)) this.db.run(`ALTER TABLE repairs ADD COLUMN ${column} TEXT`);
    }
    this.db.run(`CREATE TABLE IF NOT EXISTS attempts (
      repairId TEXT NOT NULL REFERENCES repairs(id), number INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (repairId, number))`);
    this.db.run("CREATE TABLE IF NOT EXISTS boxRounds (id TEXT PRIMARY KEY, startedAt INTEGER NOT NULL, body TEXT NOT NULL)");
    this.db.run("CREATE TABLE IF NOT EXISTS boxDisks (source TEXT NOT NULL, print TEXT NOT NULL, tries INTEGER NOT NULL, done INTEGER NOT NULL, PRIMARY KEY (source, print))");
    // Whatever was running when the last process stopped can't be running now.
    this.db.run("UPDATE repairs SET stopped = 'interrupted', finishedAt = startedAt WHERE finishedAt IS NULL");
  }

  start(repair: Pick<RepairRow, "id" | "title" | "story" | "isPublic">) {
    this.db.query("INSERT INTO repairs (id, title, story, isPublic, startedAt) VALUES ($id, $title, $story, $isPublic, $startedAt)").run({ ...repair, startedAt: Date.now() });
  }

  addAttempt(repairId: string, attempt: Attempt) {
    this.db.query("INSERT INTO attempts (repairId, number, body) VALUES (?, ?, ?)").run(repairId, attempt.number, JSON.stringify(attempt));
  }

  finish(id: string, outcome: Pick<Outcome, "verdict" | "setup" | "stopped" | "lastWord"> | null) {
    this.db.query("UPDATE repairs SET finishedAt = $at, verdict = $verdict, stopped = $stopped, setup = $setup, lastWord = $lastWord WHERE id = $id").run({
      id, at: Date.now(), verdict: outcome?.verdict ?? null, stopped: outcome?.stopped ?? "failed", lastWord: outcome?.lastWord ?? null, setup: outcome ? JSON.stringify(outcome.setup) : null,
    });
  }

  setFamilyUrl(id: string, url: string) {
    this.db.query("UPDATE repairs SET familyUrl = ? WHERE id = ?").run(url, id);
  }

  /** The folder of the brought disk that this repair started from. */
  setDisk(id: string, disk: string) {
    this.db.query("UPDATE repairs SET disk = ? WHERE id = ?").run(disk, id);
  }

  /** Null when nobody wrote it down. `shared` means another repair started from the same disk. */
  diskOf(id: string): { disk: string; shared: boolean } | null {
    const row = this.db.query<{ disk: string; uses: number }, [string]>("SELECT disk, (SELECT count(*) FROM repairs WHERE disk = mine.disk) AS uses FROM repairs AS mine WHERE id = ? AND disk IS NOT NULL").get(id);
    return row && { disk: row.disk, shared: row.uses > 1 };
  }

  remove(id: string) {
    this.db.transaction(() => {
      this.db.query("DELETE FROM attempts WHERE repairId = ?").run(id);
      this.db.query("DELETE FROM repairs WHERE id = ?").run(id);
      // A deleted repair leaves no title or file name behind.
      for (const round of this.rounds(-1)) if (round.disks.some(({ repairId }) => repairId === id)) this.keepRound({ ...round, disks: round.disks.filter(({ repairId }) => repairId !== id) });
    })();
  }

  keepRound(round: Round) {
    this.db.query("INSERT OR REPLACE INTO boxRounds (id, startedAt, body) VALUES (?, ?, ?)").run(round.id, round.startedAt, JSON.stringify(round));
  }

  /** The newest first. */
  rounds(limit = 50): Round[] {
    return this.db.query<{ body: string }, [number]>("SELECT body FROM boxRounds ORDER BY startedAt DESC LIMIT ?").all(limit).map((row) => JSON.parse(row.body));
  }

  /** What happened to this exact version of a disk in Box. `tries` counts only the ones that failed. */
  boxDisk(source: string, print: string): { tries: number; done: boolean } {
    const row = this.db.query<{ tries: number; done: number }, [string, string]>("SELECT tries, done FROM boxDisks WHERE source = ? AND print = ?").get(source, print);
    return { tries: row?.tries ?? 0, done: row?.done === 1 };
  }

  setBoxDisk(source: string, print: string, { tries, done }: { tries: number; done: boolean }) {
    this.db.query("INSERT OR REPLACE INTO boxDisks (source, print, tries, done) VALUES (?, ?, ?, ?)").run(source, print, tries, done ? 1 : 0);
  }

  get(id: string): RepairRow | null {
    const row = this.db.query<Stored, [string]>("SELECT * FROM repairs WHERE id = ?").get(id);
    return row && read(row);
  }

  list(): RepairSummary[] {
    return this.db.query<Omit<RepairSummary, "isPublic" | "hasScreen"> & { isPublic: number; hasScreen: number | null }, []>(`
      SELECT id, title, story, isPublic, startedAt, finishedAt, verdict, stopped, familyUrl,
        (SELECT count(*) FROM attempts WHERE repairId = id) AS attempts,
        (SELECT count(*) FROM attempts WHERE repairId = id AND NOT json_extract(body, '$.kept')) AS rolledBack,
        (SELECT json_array_length(body, '$.evidence.screens') FROM attempts WHERE repairId = id AND json_extract(body, '$.kept') ORDER BY number DESC LIMIT 1) AS hasScreen
      FROM repairs ORDER BY startedAt DESC, repairs.rowid DESC`).all().map((row) => ({ ...row, isPublic: row.isPublic === 1, hasScreen: Boolean(row.hasScreen) }));
  }

  /** What the last kept attempt showed. */
  keptScreen(repairId: string): ScreenShot | null {
    const row = this.db.query<{ body: string }, [string]>("SELECT body FROM attempts WHERE repairId = ? AND json_extract(body, '$.kept') ORDER BY number DESC LIMIT 1").get(repairId);
    return row && restingScreen(JSON.parse(row.body));
  }

  /** How this repair showed that the program remembers. Null when it never did. */
  proof(repairId: string): Attempt["proof"] {
    const row = this.db.query<{ body: string }, [string]>("SELECT body FROM attempts WHERE repairId = ? AND json_extract(body, '$.verdict') = 'remembers' LIMIT 1").get(repairId);
    return row && (JSON.parse(row.body) as Attempt).proof;
  }

  attempts(repairId: string): Attempt[] {
    return this.db.query<{ body: string }, [string]>("SELECT body FROM attempts WHERE repairId = ? ORDER BY number").all(repairId).map((row) => JSON.parse(row.body));
  }

  close() {
    this.db.close();
  }
}

const read = ({ disk: _, ...row }: Stored): RepairRow => ({ ...row, isPublic: row.isPublic === 1, setup: row.setup && JSON.parse(row.setup) });
