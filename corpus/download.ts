import { cp, mkdtemp, readdir, rename, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { $ } from "bun";
import { checksumOf, FILES, isPackaging, PROGRAMS } from "./index";

/** Downloads every program, or only those named, at its exact commit into corpus/files, which git ignores, and checks it. */
export async function filesIn(folder: string) {
  const all = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = all.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));
  return Promise.all(files.map(async (file) => ({ path: relative(folder, file), contents: await Bun.file(file).bytes() })));
}

if (import.meta.main) {
  const only = process.argv.slice(2);
  let failed = 0;
  for (const { id, source, commit, sha256 } of PROGRAMS.filter((program) => only.length === 0 || only.includes(program.id))) {
    const target = join(FILES, id);
    if (await stat(target).catch(() => null)) {
      const right = checksumOf(await filesIn(target)) === sha256;
      if (!right) failed++;
      console.log(`${id}: ${right ? "already here" : "CHANGED on this computer. Delete it and run this again"}`);
      continue;
    }
    const work = await mkdtemp(join(tmpdir(), "attic-corpus-"));
    try {
      await $`git init -q && git fetch -q --depth 1 ${source}.git ${commit} && git -c core.autocrlf=false checkout -q FETCH_HEAD && rm -rf .git`.cwd(work).quiet();
      for (const name of await readdir(work)) if (isPackaging(name)) await rm(join(work, name), { recursive: true });
      for (const { path } of await filesIn(work)) if (/\.md$/i.test(path)) await rm(join(work, path));
      if (checksumOf(await filesIn(work)) !== sha256) throw new Error("the checksum is different");
      await cp(work, `${target}.new`, { recursive: true });
      await rename(`${target}.new`, target);
      console.log(`${id}: downloaded`);
    } catch (error) {
      failed++;
      console.log(`${id}: FAILED, ${error instanceof Error ? error.message : error}`);
    } finally {
      await rm(work, { recursive: true, force: true });
    }
    // Be polite to the server.
    await Bun.sleep(2_000);
  }
  process.exit(failed ? 1 : 0);
}
