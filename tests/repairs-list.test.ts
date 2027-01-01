import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Attempt } from "../src/repair/loop";
import type { RepairSummary } from "../src/repair/store";
import { DEFAULT_CONFIG } from "../src/types";
import { minutesLeft } from "../src/web/live";
import { connect, type Site, startSite, visitorCookie } from "./site";

let site: Site;
beforeAll(async () => (site = await startSite()));
afterAll(() => site.close());

const setup = { config: { ...DEFAULT_CONFIG, command: "SHOP.COM" }, changes: [] };
const attempt = (number: number, screens: string[], more: Partial<Attempt>) => ({
  number, reason: "", decidedBy: "known-fix", change: null, before: setup.config, proof: null, verdict: "dead", kept: false, tookMs: 1,
  evidence: { screens: screens.map((png) => ({ png: btoa(png), width: 640, height: 400, text: png, at: 0, after: "" })) }, ...more,
}) as unknown as Attempt;

function add(title: string, isPublic: boolean, attempts: Attempt[], end: "finished" | "running" = "finished") {
  const id = crypto.randomUUID();
  const { store } = site.repairs;
  store.start({ id, title, story: "[story]", isPublic });
  for (const each of attempts) store.addAttempt(id, each);
  if (end === "finished") store.finish(id, { verdict: attempts.findLast(({ kept }) => kept)?.verdict ?? "dead", stopped: "attempt limit", lastWord: null, setup });
  return id;
}
const list = async (headers = {}) => (await (await site.get("/api/repairs", headers)).json()) as RepairSummary[];

test("the list says how each repair went, and shows its last kept screen", async () => {
  const id = add("Shop", true, [
    attempt(1, ["one", "gave up"], { kept: true }), attempt(2, ["two"], {}),
    attempt(3, ["its own screen", "after a key"], { kept: true, verdict: "responds" }), attempt(4, ["four"], {}),
  ]);
  const dead = add("Dead", true, [attempt(1, ["loading", "last words"], { kept: true })]);
  const empty = add("Nothing", true, []);
  const running = add("Slow", true, [attempt(1, [], { kept: true })], "running");
  const all = await list();
  const find = (id: string) => all.find((each) => each.id === id);
  expect(find(id)).toMatchObject({ attempts: 4, rolledBack: 2, hasScreen: true, stopped: "attempt limit" });
  expect(find(empty)).toMatchObject({ attempts: 0, rolledBack: 0, hasScreen: false });
  expect(find(running)).toMatchObject({ attempts: 1, hasScreen: false, finishedAt: null, verdict: null });
  // The pictures are fetched one by one, so a long list stays small.
  expect(JSON.stringify(all)).not.toContain("png");

  const screen = await site.get(`/api/repairs/${id}/screen`);
  expect(screen.headers.get("content-type")).toBe("image/png");
  expect(await screen.text()).toBe("its own screen");
  // A program that gave up is best told by what it said last.
  expect(await (await site.get(`/api/repairs/${dead}/screen`)).text()).toBe("last words");
  expect((await site.get(`/api/repairs/${running}/screen`)).status).toBe(404);
});

test("a private repair, its screen and its family link are only for the owner", async () => {
  const id = add("Private shop", false, [attempt(1, ["secret"], { kept: true, verdict: "responds" })]);
  const open = add("Open shop", true, []);
  for (const each of [id, open]) site.repairs.store.setFamilyUrl(each, `/family/${each}`);
  const seen = await list();
  expect(seen.some((each) => each.id === id)).toBe(false);
  expect(seen.find((each) => each.id === open)!.familyUrl).toBeNull();
  expect((await site.get(`/api/repairs/${id}/screen`)).status).toBe(404);
  expect((await list(site.asOwner)).find((each) => each.id === id)).toMatchObject({ isPublic: false, familyUrl: `/family/${id}` });
  const mine = await site.get(`/api/repairs/${id}/screen`, site.asOwner);
  expect([mine.status, mine.headers.get("cache-control")]).toEqual([200, "no-store"]);
});

test("a page that comes back is told the time that is really left", async () => {
  await site.shelve("LEDGER");
  const cookie = await visitorCookie(site);
  const helloOf = async () => {
    const page = await connect(site, "shelf=ledger", { cookie });
    const hello = new Promise<{ leftMs: number }>((resolve) => page.socket.addEventListener("message", ({ data }) => {
      if (typeof data === "string" && JSON.parse(data).type === "hello") resolve(JSON.parse(data));
    }));
    return { page, hello: await hello };
  };
  const first = await helloOf();
  expect(first.hello.leftMs).toBe(10 * 60_000);
  await first.page.shows("SHOP LEDGER");
  await Bun.sleep(300);
  await first.page.close();
  const second = await helloOf();
  expect(second.hello.leftMs).toBeLessThanOrEqual(10 * 60_000 - 300);
  expect(second.hello.leftMs).toBeGreaterThan(9 * 60_000);
  await second.page.close();
}, 30_000);

test("minutes left are whole, never zero, and only told near the end", () => {
  const left = (ms: number) => minutesLeft(1_000 + ms, 1_000);
  expect([600_000, 540_001, 540_000, 60_000, 1, -5].map(left)).toEqual([10, 10, 9, 1, 1, 1]);
  expect([left(30 * 60_000), left(30 * 60_000 + 1), minutesLeft(null, 0)]).toEqual([30, null, null]);
});
