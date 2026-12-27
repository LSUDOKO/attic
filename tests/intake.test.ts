import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateRawSync, gunzipSync } from "node:zlib";
import { type Disk, intake, type RawFile, Refused } from "../src/intake";
import { changedOriginals, keepOriginals } from "../src/intake/originals";
import { programFile } from "./programs";

const bytes = (text: string) => new TextEncoder().encode(text);
const fixture = async (name: string) => Bun.file(new URL(`./disks/${name}`, import.meta.url)).bytes();
const image = async (name: string) => new Uint8Array(gunzipSync(await fixture(`${name}.img.gz`)));
const words = (disk: Disk, path: string) => new TextDecoder().decode(disk.files.find((file) => file.path === path)?.contents);
const why = (upload: RawFile[]) => {
  try {
    intake(upload);
  } catch (error) {
    if (error instanceof Refused) return error.message;
    throw error;
  }
  return "accepted";
};

type Entry = { path: string; contents?: Uint8Array; claims?: number; mode?: number; flags?: number; method?: number };
/** Writes a zip by hand, because no honest zip program will make the ones we must refuse. */
function zip(entries: Entry[]): Uint8Array {
  const parts: Buffer[] = [];
  const index: Buffer[] = [];
  let at = 0;
  for (const { path, contents = bytes("x"), claims = contents.length, mode = 0, flags = 0, method = 8 } of entries) {
    const name = Buffer.from(path);
    const packed = method === 8 ? deflateRawSync(contents) : contents;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt8(mode ? 3 : 0, 5);
    entry.writeUInt16LE(flags, 8);
    entry.writeUInt16LE(method, 10);
    entry.writeUInt32LE(Bun.hash.crc32(contents) >>> 0, 16);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(claims, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE((mode << 16) >>> 0, 38);
    entry.writeUInt32LE(at, 42);
    index.push(entry, name);
    parts.push(local, name, Buffer.from(packed));
    at += 30 + name.length + packed.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(Buffer.concat(index).length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, ...index, end]);
}
const zipped = (...entries: Entry[]): RawFile[] => [{ path: "disk.zip", contents: zip(entries) }];

describe("floppy images made by mtools", () => {
  test.each(["floppy360", "floppy1440", "disk16"])("%s", async (name) => {
    const disk = intake([{ path: `${name}.img`, contents: await image(name) }]);
    expect(disk.files.map((file) => file.path).toSorted()).toEqual(["README.TXT", "SHOP/DATA/LONG.DAT", "SHOP/LEDGER.COM"]);
    expect(words(disk, "README.TXT")).toBe("Kept by hand since 1994\r\n");
    expect(words(disk, "SHOP/DATA/LONG.DAT")).toBe(Array.from({ length: 3000 }, (_, i) => `${i + 1}\n`).join(""));
    expect(disk.files.find((file) => file.path === "SHOP/LEDGER.COM")!.contents).toEqual((await programFile("LEDGER")).contents);
    expect(disk.main).toBe("SHOP/LEDGER.COM");
  });

  test("a disk from before DOS wrote its own description still opens", async () => {
    const old = await image("floppy360");
    old.fill(0, 0, 512);
    expect(intake([{ path: "old.img", contents: old }]).files).toHaveLength(3);
  });

  test("a file that loops back on itself is refused", async () => {
    const looped = await image("floppy360");
    // Every entry of the file table points at cluster 2.
    for (let i = 512 + 3; i < 512 + 1024; i += 3) looped.set([0x02, 0x20, 0x00], i);
    expect(why([{ path: "loop.img", contents: looped }])).toMatch(/damaged/);
  });

  test("something that isn't a DOS disk is refused", () => {
    expect(why([{ path: "photo.img", contents: new Uint8Array(400_000).fill(7) }])).toMatch(/isn't a DOS disk/);
  });
});

describe("zips and folders", () => {
  test("a zip made by Info-ZIP opens", async () => {
    const disk = intake([{ path: "folder.zip", contents: await fixture("folder.zip") }]);
    expect(disk.files.map((file) => file.path).toSorted()).toEqual(["README.TXT", "SHOP/LEDGER.COM"]);
  });

  test("a zip that holds only a floppy image opens the image", async () => {
    expect(intake([{ path: "image.zip", contents: await fixture("image.zip") }]).main).toBe("SHOP/LEDGER.COM");
  });

  test("a folder drops its modern wrapper and names DOS can't open, and says so", () => {
    const disk = intake([
      { path: "Dad's old floppy/shop/ledger.com", contents: bytes("x") },
      { path: "Dad's old floppy/notes from dad.txt", contents: bytes("x") },
      { path: "Dad's old floppy/.DS_Store", contents: bytes("x") },
    ]);
    expect(disk.files.map((file) => file.path)).toEqual(["SHOP/LEDGER.COM"]);
    expect(disk.leftOut).toEqual(["notes from dad.txt"]);
  });
});

describe("unsafe archives are refused", () => {
  const cases: [string, RawFile[], RegExp][] = [
    ["a path that climbs out", zipped({ path: "../../etc/passwd" }), /outside its own folder/],
    ["a path that climbs out with DOS slashes", zipped({ path: "..\\EVIL.COM" }), /outside its own folder/],
    ["an absolute path", zipped({ path: "/etc/passwd" }), /outside its own folder/],
    ["a path on another drive", zipped({ path: "D:\\X.COM" }), /outside its own folder/],
    ["a link", zipped({ path: "LINK", contents: bytes("/etc/passwd"), mode: 0o120777 }), /link/],
    ["a zip bomb that lies about its size", zipped({ path: "BOMB.DAT", contents: new Uint8Array(51 * 1024 * 1024), claims: 10 }), /too big/],
    ["many files that are too big together", zipped(...["A", "B", "C"].map((path) => ({ path, contents: new Uint8Array(20 * 1024 * 1024) }))), /too big|more than/],
    ["too many files", zipped(...Array.from({ length: 2001 }, (_, i) => ({ path: `F${i}` }))), /more than 2000 files/],
    ["a password", zipped({ path: "A.COM", flags: 1 }), /password/],
    ["a packing method we don't know", zipped({ path: "A.COM", method: 6 }), /very old zip/],
    ["two files with one DOS name", zipped({ path: "a.txt" }, { path: "A.TXT" }), /same DOS name/],
    ["a file that is also a folder", zipped({ path: "A" }, { path: "A/B" }), /both a file and a folder/],
    ["a damaged zip", [{ path: "x.zip", contents: zip([{ path: "A.COM" }]).slice(0, 40) }], /damaged/],
    ["an empty upload", [], /no files/],
  ];
  test.each(cases)("%s", (_, upload, message) => {
    expect(why(upload)).toMatch(message);
  });

  test("a DOS device name never becomes a file", () => {
    expect(intake(zipped({ path: "CON" }, { path: "aux.txt" }, { path: "OK.TXT" }))).toMatchObject({
      files: [{ path: "OK.TXT" }], leftOut: ["CON", "aux.txt"],
    });
  });
});

describe("which system a program is for", () => {
  /** An .EXE that is a DOS stub followed by a newer header. */
  const exe = (mark: string, stub = "", target = 2) => {
    const data = Buffer.alloc(0x200);
    data.write("MZ", 0);
    data.write(stub, 0x50);
    data.writeUInt32LE(0x100, 0x3c);
    data.write(mark, 0x100);
    data[0x136] = target;
    return new Uint8Array(data);
  };
  const plain = new Uint8Array(Buffer.concat([Buffer.from("MZ"), Buffer.alloc(600)]));
  test.each([
    ["GAME.EXE", plain, "dos"],
    ["GO.COM", bytes("anything"), "dos"],
    ["GO.BAT", bytes("game\r\n"), "dos"],
    ["WIN.EXE", exe("NE"), "windows-16"],
    ["OLDOS2.EXE", exe("NE", "", 1), "os2"],
    ["WIN95.EXE", exe("PE\0\0"), "windows-32"],
    ["DOOM.EXE", exe("LE", "DOS/4GW Protected Mode"), "dos"],
    ["DRIVER.EXE", exe("LE", "This program cannot be run"), "windows-16"],
    ["OS2.EXE", exe("LX"), "os2"],
  ])("%s", (path, contents, kind) => {
    expect(intake([{ path, contents }, { path: "README.TXT", contents: bytes("hi") }]).programs).toEqual([{ path, kind: kind as never }]);
  });

  test("a Windows program is never offered as the one to run", () => {
    expect(intake([{ path: "WIN95.EXE", contents: exe("PE\0\0") }, { path: "A.TXT", contents: bytes("") }]).main).toBeNull();
  });

  test("the main program beats its installer and helpers", () => {
    const big = new Uint8Array(50_000);
    const pick = (...files: [string, Uint8Array][]) => intake(files.map(([path, contents]) => ({ path, contents }))).main;
    expect(pick(["INSTALL.EXE", big], ["SHOP.EXE", plain], ["README.COM", plain])).toBe("SHOP.EXE");
    expect(pick(["SHOP.EXE", plain], ["START.BAT", bytes("set X=1\r\nshop\r\n")])).toBe("START.BAT");
    expect(pick(["SHOP.EXE", plain], ["CLEAN.BAT", bytes("del *.bak\r\n")])).toBe("SHOP.EXE");
  });
});

test("originals are kept read-only and any change is noticed", async () => {
  const folder = await mkdtemp(join(tmpdir(), "attic-originals-"));
  try {
    const sums = await keepOriginals(folder, [{ path: "A.TXT", contents: bytes("a") }, { path: "SUB/B.TXT", contents: bytes("b") }]);
    expect(sums["A.TXT"]).toBe("ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb");
    expect((await Bun.file(join(folder, "SUB/B.TXT")).stat()).mode & 0o222).toBe(0);
    expect(await changedOriginals(folder, sums)).toEqual([]);
    expect(keepOriginals(folder, [])).rejects.toThrow("already holds");
    await rm(join(folder, "A.TXT"));
    await Bun.write(join(folder, "NEW.TXT"), "n");
    expect(await changedOriginals(folder, sums)).toEqual(["A.TXT", "NEW.TXT"]);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
