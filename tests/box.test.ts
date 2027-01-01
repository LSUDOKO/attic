import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import { boxFromEnv, type Sent, sendToBox } from "../src/export/box";
import { MAX_FILES } from "../src/intake";
import { DEFAULT_CONFIG } from "../src/types";
import { standIn, table } from "./cloud";
import { programFile } from "./programs";
import { type Site, startSite } from "./site";

let site: Site | undefined;
afterEach(async () => {
  await site?.close();
  site = undefined;
});

const BASE = "http://sprite.internal/v1/gateway/box/c1";
const NAME = `the-shop-${"a".repeat(32)}`;
const today = () => new Date().toISOString().slice(0, 10);

async function family(options: Parameters<typeof startSite>[1] = {}, env = {}) {
  site = await startSite(env, options);
  const folder = join(site.root, "family", NAME);
  await Bun.write(join(folder, "recipe.json"), JSON.stringify({ title: "The shop", config: { ...DEFAULT_CONFIG, command: "SHOP.EXE" }, answers: [] }));
  await Bun.write(join(folder, "disk", "DATA", "CUST.DBF"), table());
  await Bun.write(join(folder, "disk", "NOTE.TXT"), "hello");
  await Bun.write(join(folder, "disk", "DATA", "NOTE.TXT"), "other");
  const send = (name = NAME, headers: Record<string, string> = { origin: site!.url }) => fetch(`${site!.url}/api/family/box?name=${encodeURIComponent(name)}`, { method: "POST", headers });
  return { site, send, sent: async () => ((await (await send()).json()) as { done: Sent }).done };
}

test("with Box off there is no button and the route says so", async () => {
  expect(boxFromEnv({})).toBeNull();
  const { site, send } = await family();
  expect(await (await site.get("/api/settings")).json()).toMatchObject({ box: false });
  expect((await send()).status).toBe(404);
});

test("the files and their spreadsheets go to one new folder, with the program's name and the date", async () => {
  const cloud = standIn();
  const { site, sent } = await family({ box: cloud.box });
  expect(await (await site.get("/api/settings")).json()).toMatchObject({ box: true });
  const folder = `The shop ${today()}`;
  expect(await sent()).toEqual({ folder, sent: 4, notSent: [] });
  expect(cloud.folders).toEqual([folder]);
  expect([...cloud.files.keys()].map((key) => key.split("/")[1])).toEqual(["DATA - CUST.DBF", "DATA - CUST.DBF.csv", "DATA - NOTE.TXT", "NOTE.TXT"]);
  expect(cloud.files.get(`${folder}/DATA - CUST.DBF.csv`)).toContain("NAME\r\nRao");
  expect(cloud.files.get(`${folder}/NOTE.TXT`)).toBe("hello");
  // The connector has the key. Attic has none to send.
  for (const { headers } of cloud.calls) expect(headers.has("authorization")).toBe(false);
  // A second time the same day never mixes with the first.
  expect((await sent()).folder).toMatch(new RegExp(`^${folder} \\d\\d\\.\\d\\d\\.\\d\\d$`));
  expect(cloud.files.size).toBe(8);
});

test("only the family's link opens this, and only from our own page", async () => {
  const cloud = standIn();
  const { site, send } = await family({ box: cloud.box });
  for (const name of ["", "guess", "../family", `the-shop-${"b".repeat(32)}`]) expect((await send(name, site.asOwner)).status).toBe(404);
  expect((await send(NAME, { origin: "https://elsewhere.example" })).status).toBe(403);
  expect((await send(NAME, {})).status).toBe(403);
  expect(cloud.calls).toHaveLength(0);
});

test("it says which files did not go, and never repeats what Box said", async () => {
  const cloud = standIn({ refuse: (name) => (name === "NOTE.TXT" ? 507 : 0) });
  const { site, sent } = await family({ box: cloud.box });
  await Bun.write(join(site.root, "family", NAME, "disk", "ODD.DBF"), "not a table");
  expect(await sent()).toMatchObject({
    sent: 4, notSent: [{ name: "NOTE.TXT", why: "Box refused it (507)." }, { name: "ODD.DBF.csv", why: "Attic can't read this table, so there is no spreadsheet of it." }],
  });
});

test("when Box can't be reached nothing is claimed", async () => {
  const { site, send } = await family({ box: boxFromEnv({ ATTIC_BOX_URL: BASE }, () => Promise.reject(new TypeError("no line"))) });
  const answer = await send();
  expect(answer.status).toBe(502);
  expect(((await answer.json()) as { error: string }).error).toContain("nothing was sent");
  expect((site.failures[0] as Error).message).toBe("Box could not be reached");
});

test("one at a time, and only a few in an hour", async () => {
  const cloud = standIn({ wait: 30 });
  const { send } = await family({ box: cloud.box });
  const [first, second] = await Promise.all([send(), send()]);
  expect([first!.status, second!.status].sort()).toEqual([200, 409]);
  await Promise.all([first!.text(), second!.text()]);
  const later = [];
  for (let i = 0; i < 5; i++) {
    const answer = await send();
    await answer.text();
    later.push(answer.status);
  }
  expect(later.at(-1)).toBe(429);
});

test("more than the limit for a disk is refused before anything is sent", async () => {
  const cloud = standIn();
  const { box, calls } = cloud;
  const many = Array.from({ length: MAX_FILES + 1 }, (_, i) => ({ path: `F${i}`, contents: new Uint8Array(1) }));
  await expect(sendToBox(box, "Shop", many)).rejects.toThrow("too much to send");
  await expect(sendToBox(box, "Shop", [])).rejects.toThrow("no files");
  expect(calls).toHaveLength(0);
  await sendToBox(box, "Bills / 97\\old\n ", [{ path: "A", contents: new Uint8Array(1) }], new Date("2026-12-27T10:00:00Z"));
  expect(cloud.folders).toEqual(["Bills 97 old 2026-12-27"]);
});

test("the owner can send the disk as it was brought, and nobody else can", async () => {
  const cloud = standIn();
  site = await startSite({}, { box: cloud.box });
  const form = new FormData();
  form.append("SHOP/LEDGER.COM", new Blob([(await programFile("LEDGER")).contents as BlobPart]));
  form.append("SHOP/CUST.DBF", new Blob([table()]));
  const { id: disk } = (await (await site.post("/api/disks", form)).json()) as { id: string };
  const { id } = (await (await site.post("/api/repairs", { disk, program: "SHOP/LEDGER.COM", title: "The shop", story: "", savesNothing: true })).json()) as { id: string };
  await site.repairs.finished();
  const send = (headers: Record<string, string>, of = id) => fetch(`${site!.url}/api/repairs/${of}/box`, { method: "POST", headers });

  expect((await send({ origin: site.url })).status).toBe(401);
  expect((await send(site.asOwner, crypto.randomUUID())).status).toBe(404);
  expect(cloud.calls).toHaveLength(0);

  const { done } = (await (await send(site.asOwner)).json()) as { done: Sent };
  expect(done).toEqual({ folder: `The shop ${today()}`, sent: 3, notSent: [] });
  expect([...cloud.files.keys()].map((key) => key.split("/")[1]).sort()).toEqual(["SHOP - CUST.DBF", "SHOP - CUST.DBF.csv", "SHOP - LEDGER.COM"]);
}, 120_000);
