import { mkdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { filesIn } from "../corpus/download";
import { FILES, PROGRAMS } from "../corpus/index";
import { LEDGERS } from "../corpus/ledgers";
import { readDisk, writeChanges } from "../src/engine/disk";
import { intake } from "../src/intake";
import { memoryFor, memoryFromEnv } from "../src/repair/memory";
import { answersOf, LIMITS, repair, type RepairOptions } from "../src/repair/loop";
import { modelAdvisor, modelFromEnv } from "../src/repair/model";
import type { ProofPlan } from "../src/repair/proof";
import { RepairStore } from "../src/repair/store";
import { type About, Shelf } from "../src/server/shelf";
import { readSettings } from "../src/server/settings";
import { type DiskFile, firstConfig } from "../src/types";
import { DISK_FOLDER, localWorkshop, RECIPE_FILE } from "../src/workshop/local";

/**
 * Run this before Attic itself starts, after `bun corpus/download.ts tde mined bwbasic eliza foxcalc sudoku86 vitetris`.
 * With a model, `doszip` and `fed` too. Without one they stop before saving is proved.
 * Repairs programs that we may show, and puts each on the public shelf with its real repair log.
 * With names, only those: `bun ops/seed-shelf.ts shop-ledger`.
 * `--from-memory fed` mends a program once more with no model and no keys given, only with what the repair memory holds.
 * That repair goes in the public log too, whatever comes of it, and the shelf stays as it is.
 */
type Entry = Pick<About, "title" | "what" | "author" | "year" | "licence" | "source" | "hint"> & {
  slug: string; program: string; files(): Promise<DiskFile[]>; plan?: ProofPlan; savesNothing?: boolean; advisor?: RepairOptions["advisor"];
};

/** Free programs from the corpus. Their author, licence and source come from the list there. */
const FREE: Record<string, { title?: string; author?: string; what: string; hint: string }> = {
  mined: { what: "A text editor. It needs a small memory helper that was missing, so it would not start.", hint: "Type something, press F2, type NOTE.TXT and press Enter." },
  tde: { author: "Frank Davis and Jason Hood", what: "A text editor that its authors gave away for everybody to use.", hint: "Type NOTE.TXT and press Enter. Write something, then press F2 to save it." },
  bwbasic: { what: "A BASIC, like the one that came with many home computers.", hint: '10 PRINT "HELLO" and Enter, then RUN and Enter. SAVE "MINE.BAS" keeps it.' },
  eliza: { what: "One of the first programs that you could talk to.", hint: "Type a sentence about how you feel and press Enter." },
  foxcalc: { what: "A calculator with buttons on the screen. It needs a small memory helper that was missing, so it would not start.", hint: "Type 12+30 and press Enter." },
  sudoku86: { what: "Sudoku, made to run on the very first PCs.", hint: "Use the arrow keys to move, and the digits to fill a square." },
  // Nobody wrote down how these two save. A model has to work it out, and its failed tries are in the public log.
  doszip: { what: "A file manager with a text editor of its own.", hint: "The arrow keys move the bar. Press F4 on a text file to change it, and F10 to leave." },
  fed: { what: "A text editor. It needs a small memory helper that was missing, so it would not start.", hint: "Type something. Ctrl+W and Enter saves it, and Ctrl+O opens a file." },
  vitetris: { title: "Vitetris", what: "The game of falling blocks.", hint: "Press Enter to start. The arrow keys move and turn the blocks." },
};
// The first one is also on the start page.
const ENTRIES: Entry[] = [];
for (const [id, about] of Object.entries(FREE)) {
  const program = PROGRAMS.find((each) => each.id === id)!;
  if (!(await stat(join(FILES, id)).catch(() => null))) {
    console.log(`${id}: not downloaded, so it is left out`);
    continue;
  }
  ENTRIES.push({
    slug: id, title: program.title, author: program.author, year: "", licence: program.licence, source: program.source, ...about,
    program: program.program.toUpperCase(), plan: program.plan, savesNothing: program.savesNothing,
    files: async () => intake(await filesIn(join(FILES, id))).files,
  });
}

ENTRIES.push(...LEDGERS);

const fromMemory = process.argv.includes("--from-memory");
const only = process.argv.slice(2).filter((each) => !each.startsWith("--"));
const root = resolve(readSettings(process.env).ATTIC_DATA);
await mkdir(root, { recursive: true });
const store = new RepairStore(join(root, "attic.sqlite"));
const shelf = new Shelf(root);
const model = fromMemory ? null : modelFromEnv(process.env);
const memory = memoryFor(memoryFromEnv(process.env, fetch, (error) => console.log(error instanceof Error ? error.message : "The memory failed")), true);
if (fromMemory && (!memory || only.length === 0)) throw new Error("--from-memory needs ATTIC_PINECONE_URL and the name of a program.");
for (const { slug, program, files, plan, savesNothing, ...about } of ENTRIES.filter((entry) => only.length === 0 || only.includes(entry.slug))) {
  if (!fromMemory && (await shelf.about(slug))) {
    console.log(`${slug}: already on the shelf`);
    continue;
  }
  const disk = await files();
  const workshop = localWorkshop(root, "seed");
  await workshop.load(disk);
  const id = crypto.randomUUID();
  store.start({ id, title: fromMemory ? `${about.title}, again, with only her memory` : about.title, story: "", isPublic: true });
  const outcome = await repair({
    workshop, plan: fromMemory ? undefined : plan, savesNothing, memory, title: about.title, config: firstConfig(program), files: disk.map(({ path }) => path), programs: disk.map(({ path }) => path).filter((path) => /\.(EXE|COM|BAT)$/.test(path)),
    // ops/deploy.ts gives each program ten minutes, with its download. A repair that is cut off would stand in the public log as unfinished.
    limits: { ...LIMITS, minutes: 8 },
    advisor: model ? modelAdvisor({ ...model, onProblem: (problem) => console.log(problem) }) : undefined,
    onAttempt: (attempt) => store.addAttempt(id, attempt),
  });
  store.finish(id, outcome);
  console.log(`${slug}: ${outcome.verdict} after ${outcome.attempts.length} attempts (${outcome.stopped})`);
  if (fromMemory || (outcome.verdict !== "remembers" && outcome.verdict !== "responds")) continue;
  const made = join(root, "made", slug);
  await writeChanges(join(made, DISK_FOLDER), { ...(await readDisk(join(root, "seed", "disk"))), deleted: [] });
  await Bun.write(join(made, RECIPE_FILE), JSON.stringify({ title: about.title, config: outcome.setup.config, answers: answersOf(outcome.setup) }));
  const { png, width, height, text } = outcome.attempts.findLast((attempt) => attempt.kept)!.evidence.screens[0]!;
  await shelf.add(slug, { ...about, verdict: outcome.verdict, repairId: id, screen: { png, width, height, text } }, made);
}
store.close();
