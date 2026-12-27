import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import { dbfToCsv } from "../src/export/dbf";
import { DEFAULT_CONFIG } from "../src/types";
import { type Site, startSite } from "./site";

type Field = [name: string, type: string, length: number];
/** Writes a table byte by byte, as the published dBASE III layout says. `deleted` rows get the star that dBASE gives them. */
function table(fields: Field[], rows: { values: (string | number[])[]; deleted?: boolean }[], { count = rows.length, kind = 0x03 } = {}) {
  const header = 32 + fields.length * 32 + 1;
  const size = 1 + fields.reduce((sum, [, , length]) => sum + length, 0);
  const bytes = new Uint8Array(header + rows.length * size + 1).fill(0x20, header);
  const view = new DataView(bytes.buffer);
  bytes.set([kind, 97, 8, 15]);
  view.setUint32(4, count, true);
  view.setUint16(8, header, true);
  view.setUint16(10, size, true);
  fields.forEach(([name, type, length], i) => {
    bytes.set(new TextEncoder().encode(name), 32 + i * 32);
    bytes[32 + i * 32 + 11] = type.charCodeAt(0);
    bytes[32 + i * 32 + 16] = length;
  });
  bytes[header - 1] = 0x0d;
  rows.forEach(({ values, deleted }, r) => {
    let at = header + r * size;
    bytes[at++] = deleted ? 0x2a : 0x20;
    values.forEach((value, i) => {
      bytes.set(typeof value === "string" ? new TextEncoder().encode(value) : value, at);
      at += fields[i]![2];
    });
  });
  bytes[bytes.length - 1] = 0x1a;
  return bytes;
}
const SHOP: Field[] = [["NAME", "C", 16], ["OWES", "N", 8], ["SINCE", "D", 8], ["PAID", "L", 1]];
const lines = (bytes: Uint8Array) => dbfToCsv(bytes).replace("\ufeff", "").trimEnd().split("\r\n");

let site: Site | undefined;
afterEach(async () => {
  await site?.close();
  site = undefined;
});

test("a table keeps its names, numbers, dates and old letters, and leaves out deleted records", () => {
  const bytes = table(SHOP, [
    { values: ["Rao, \"Mrs\"", "  120.50", "19970815", "T"] },
    { values: ["Gone", "    1.00", "19970816", "F"], deleted: true },
    { values: [[0x9a, 0x62, 0x65, 0x72], "   -3.00", "", "?"] }, // "Über" in the letters of an old PC
  ]);
  expect(lines(bytes)).toEqual(["NAME,OWES,SINCE,PAID", '"Rao, ""Mrs""",120.50,1997-08-15,yes', "Über,-3.00,,"]);
});

test("text that a spreadsheet would run is made harmless, and phone numbers stay as they are", () => {
  const bytes = table([["T", "C", 30]], ["=1+1", "@SUM(A1)", "-2+cmd", "+91 98 7654", "-12.5"].map((value) => ({ values: [value] })));
  expect(lines(bytes)).toEqual(["T", "'=1+1", "'@SUM(A1)", "'-2+cmd", "+91 98 7654", "-12.5"]);
});

test("a table that was cut short gives the records that are there", () => {
  const bytes = table(SHOP, [{ values: ["One"] }, { values: ["Two"] }], { count: 900 });
  expect(lines(bytes)).toHaveLength(3);
  expect(lines(bytes.subarray(0, bytes.length - 20))).toHaveLength(2);
});

test("anything else is refused in plain words", () => {
  for (const bytes of [new Uint8Array(), new Uint8Array(200), new TextEncoder().encode("\x03this is only a letter to somebody, not a table"), table([["X", "I", 4]], [{ values: ["abcd"] }]), table([], [])]) {
    expect(() => dbfToCsv(bytes)).toThrow("isn't a table");
  }
});

const NAME = `the-shop-${"a".repeat(32)}`;
async function family() {
  site = await startSite();
  const folder = join(site.root, "family", NAME);
  await Bun.write(join(folder, "recipe.json"), JSON.stringify({ title: "The shop", config: { ...DEFAULT_CONFIG, command: "SHOP.EXE" }, answers: [] }));
  await Bun.write(join(folder, "disk", "DATA", "CUST.DBF"), table(SHOP, [{ values: ["Rao", "1", "", "T"] }]));
  await Bun.write(join(folder, "disk", "NOTE.TXT"), "hello");
  return site;
}

test("whoever has the family's link can take the files home, and a table as a spreadsheet", async () => {
  const { get } = await family();
  expect(await (await get(`/api/family/files?name=${NAME}`)).json()).toEqual([
    { path: "DATA/CUST.DBF", size: 196, table: true }, { path: "NOTE.TXT", size: 5, table: false },
  ]);
  const note = await get(`/api/family/file?name=${NAME}&path=NOTE.TXT`);
  expect(note.headers.get("content-disposition")).toBe('attachment; filename="NOTE.TXT"');
  expect(note.headers.get("content-type")).toBe("application/octet-stream");
  expect(await note.text()).toBe("hello");
  const csv = await get(`/api/family/file?name=${NAME}&path=DATA/CUST.DBF&as=csv`);
  expect(csv.headers.get("content-disposition")).toBe('attachment; filename="CUST.csv"');
  expect(await csv.text()).toContain("Rao,1,,yes");
  expect((await get(`/api/family/file?name=${NAME}&path=NOTE.TXT&as=csv`)).status).toBe(422);
});

test("the family's page shows what the owner remembered about the program", async () => {
  const { get, root } = await family();
  expect(await (await get(`/api/family?name=${NAME}`)).json()).toEqual({ title: "The shop", story: null });
  const recipe = join(root, "family", NAME, "recipe.json");
  await Bun.write(recipe, JSON.stringify({ ...(await Bun.file(recipe).json()), story: "Dad typed every bill into this." }));
  expect(await (await get(`/api/family?name=${NAME}`)).json()).toEqual({ title: "The shop", story: "Dad typed every bill into this." });
});

test("nothing outside the family's disk can be fetched, and nothing without the link", async () => {
  const { get } = await family();
  for (const path of ["../recipe.json", "DATA/../../recipe.json", "/etc/passwd", "DATA", "", "MISSING.TXT", "%2e%2e/recipe.json"]) {
    expect((await get(`/api/family/file?name=${NAME}&path=${encodeURIComponent(path)}`)).status).toBe(404);
  }
  for (const name of ["", "guess", "../family", `the-shop-${"b".repeat(32)}`]) {
    expect((await get(`/api/family/files?name=${encodeURIComponent(name)}`)).status).toBe(404);
    expect((await get(`/api/family/file?name=${encodeURIComponent(name)}&path=NOTE.TXT`)).status).toBe(404);
  }
});
