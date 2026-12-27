import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readDisk } from "../src/engine/disk";
import { DEFAULT_CONFIG, type DiskFile, type RunJob } from "../src/types";
import type { Workshop } from "../src/workshop";
import { localWorkshop } from "../src/workshop/local";
import { LEDGER_PLAN } from "./judging";
import { programFile } from "./programs";

let root: string;
let workshop: Workshop;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "attic-workshop-"));
  workshop = localWorkshop(root);
});
afterEach(() => rm(root, { recursive: true, force: true }));

const disk = () => readDisk(join(root, "bench/disk"));
const config = { ...DEFAULT_CONFIG, command: "LEDGER.COM" };
const addRecord = (name: string): RunJob => ({
  config, answers: [], probe: false, saves: true, limitMs: 20_000,
  steps: LEDGER_PLAN.save.map((step) => (step.type === "text" ? { ...step, text: step.text.replace("{{TOKEN}}", name) } : step)),
});

test("after a restore, the disk matches byte for byte", async () => {
  const everyByte = Uint8Array.from({ length: 256 * 40 }, (_, i) => i);
  const files: DiskFile[] = [
    await programFile("LEDGER"),
    { path: "DATA/BINARY.DAT", contents: everyByte },
    { path: "EMPTY.DAT", contents: new Uint8Array() },
  ];
  await workshop.load(files);
  await workshop.change([{ kind: "makeFolder", path: "SHOP/EMPTY" }]);
  const before = await disk();
  const id = await workshop.checkpoint("Clean machine");

  // Damage it in every way: a real run that saves, a changed file, a new file, a new folder, a deleted file.
  expect((await workshop.run(addRecord("MRS PATEL"))).filesChanged).toEqual(["LEDGER.DAT"]);
  await workshop.change([{ kind: "copyFile", from: "LEDGER.COM", to: "JUNK/COPY.COM" }]);
  await Bun.write(join(root, "bench/disk/DATA/BINARY.DAT"), "damaged");
  await rm(join(root, "bench/disk/EMPTY.DAT"));
  expect(await disk()).not.toEqual(before);

  await workshop.restore(id);
  expect(await disk()).toEqual(before);
  expect(before.files.find((file) => file.path === "DATA/BINARY.DAT")!.contents).toEqual(everyByte);
}, 30_000);

test("a checkpoint can be restored again and again, and later ones don't change it", async () => {
  await workshop.load([{ path: "A.TXT", contents: new Uint8Array([1]) }]);
  const first = await workshop.checkpoint("one");
  await workshop.change([{ kind: "copyFile", from: "A.TXT", to: "B.TXT" }]);
  const second = await workshop.checkpoint("one");
  expect(second).not.toBe(first);
  for (const [id, count] of [[first, 1], [second, 2], [first, 1]] as const) {
    await workshop.restore(id);
    expect((await disk()).files).toHaveLength(count);
  }
  // A copy never replaces a file that is already there.
  expect(workshop.change([{ kind: "copyFile", from: "A.TXT", to: "A.TXT" }])).rejects.toThrow("already there");
  expect(workshop.restore("9-nothing")).rejects.toThrow();
  expect(workshop.restore("../../etc")).rejects.toThrow("Not a checkpoint name");
  expect((await disk()).files).toHaveLength(1);
});

test("the family's copy is their own", async () => {
  await workshop.load([await programFile("LEDGER")]);
  const recipe = { title: "Shop ledger", config, answers: [] };
  expect(await workshop.handOver("shop", recipe)).toEqual({ url: "/family/shop" });
  await workshop.load([]);
  const family = await readDisk(join(root, "family/shop/disk"));
  expect(family.files.map((file) => file.path)).toEqual(["LEDGER.COM"]);
  expect(await Bun.file(join(root, "family/shop/recipe.json")).json()).toEqual(recipe);
  // Records typed since then must never be overwritten by a second hand-over.
  expect(workshop.handOver("shop", recipe)).rejects.toThrow("already has a machine");
  expect(await readdir(join(root, "family"))).toEqual(["shop"]);
});
