import { expect, test } from "bun:test";
import { $ } from "bun";
import { checksumOf, PROGRAMS } from "../corpus/index";

test("30 programs, each with a licence, an exact source and a checksum", () => {
  // Loading the list already checked the shape of every entry.
  expect(PROGRAMS).toHaveLength(30);
  expect(new Set(PROGRAMS.map(({ id }) => id)).size).toBe(30);
  for (const program of PROGRAMS) {
    expect(program.licence).not.toBe("");
    expect(program.source).toStartWith("https://gitlab.com/FreeDOS/");
    expect(program.plan === undefined || !program.savesNothing).toBe(true);
  }
});

test("none of their files can be committed", async () => {
  await $`git check-ignore -q corpus/files/edit-freedos/BIN/EDIT.EXE`.cwd(`${import.meta.dir}/..`);
  expect((await $`git ls-files corpus/files`.cwd(`${import.meta.dir}/..`).text()).trim()).toBe("");
});

test("the checksum notices a changed byte and a changed name", () => {
  const files = [{ path: "B", contents: new Uint8Array([1]) }, { path: "A", contents: new Uint8Array([2]) }];
  const sum = checksumOf(files);
  expect(checksumOf(files.toReversed())).toBe(sum);
  expect(checksumOf([{ path: "B", contents: new Uint8Array([3]) }, files[1]!])).not.toBe(sum);
  expect(checksumOf([{ path: "C", contents: new Uint8Array([1]) }, files[1]!])).not.toBe(sum);
});
