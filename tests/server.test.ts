import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { DailyCap, RateLimit } from "../src/server/limits";
import { readSettings } from "../src/server/settings";
import { type Program, programFile } from "./programs";
import { connect, type Site, startSite, visitorCookie } from "./site";

async function bring(site: Site, program: Program, path = `${program}.COM`) {
  const form = new FormData();
  form.append(path, new Blob([(await programFile(program)).contents as BlobPart]));
  return site.post("/api/disks", form);
}

/** Reads live updates until the repair has finished. */
async function follow(site: Site, id: string, headers: Record<string, string> = site.asOwner) {
  const events: any[] = [];
  const response = await site.get(`/api/repairs/${id}/events`, headers);
  expect(response.headers.get("content-type")).toBe("text/event-stream");
  let rest = "";
  for await (const chunk of response.body!.pipeThrough(new TextDecoderStream() as never) as unknown as AsyncIterable<string>) {
    const parts = (rest + chunk).split("\n\n");
    rest = parts.pop()!;
    for (const part of parts) if (part.startsWith("data: ")) events.push(JSON.parse(part.slice(6)));
    if (events.at(-1)?.type === "finished") break;
  }
  return events;
}

describe("limits", () => {
  test("count in a moving window, for each visitor", () => {
    let now = 0;
    const limit = new RateLimit(3, 1_000, () => now);
    expect([1, 2, 3, 4].map(() => limit.take("a"))).toEqual([true, true, true, false]);
    expect(limit.take("b")).toBe(true);
    now = 1_001;
    expect(limit.take("a")).toBe(true);
  });

  test("the daily total starts again at midnight UTC", () => {
    let now = Date.UTC(2026, 11, 27, 23, 59);
    const cap = new DailyCap(1, () => now);
    expect([cap.take(), cap.take()]).toEqual([true, false]);
    now += 2 * 60_000;
    expect(cap.take()).toBe(true);
  });

  test("nonsense settings are refused at start-up", () => {
    expect(() => readSettings({ ATTIC_ROLE: "boss" })).toThrow();
    expect(readSettings({ ATTIC_URL: "  " }).ATTIC_URL).toBeUndefined();
  });
});

describe("the site", () => {
  let site: Site;
  beforeAll(async () => (site = await startSite({ ATTIC_MACHINES: "3", ATTIC_VISITS_PER_DAY: "8" })));
  afterAll(() => site.close());

  test("says it is well", async () => {
    expect(await (await site.get("/api/health")).json()).toEqual({ ok: true, role: "all", machines: 0, repairing: false });
  });

  test("an owner brings a disk, follows the repair, and gets a machine", async () => {
    const disk = await (await bring(site, "FOLDER", "Dad's floppy/FOLDER.COM")).json();
    expect(disk).toMatchObject({ files: 1, main: "FOLDER.COM", programs: [{ path: "FOLDER.COM", kind: "dos" }], leftOut: [] });
    const body = { disk: disk.id, program: "FOLDER.COM", title: "The shop", story: "[story]", savesNothing: false };
    const started = await site.post("/api/repairs", body);
    expect(started.status).toBe(201);
    const { id } = await started.json();
    expect((await site.post("/api/repairs", body)).status).toBe(409);

    const events = await follow(site, id);
    const attempts = events.filter((event) => event.type === "attempt").map((event) => event.attempt);
    expect(attempts.map((attempt) => attempt.number)).toEqual([1, 2]);
    expect(events.some((event) => event.type === "trying" && event.number === 2)).toBe(true);
    const { repair } = events.at(-1);
    // Nobody said how to check a record, so it must not claim more than this.
    expect(repair).toMatchObject({ verdict: "responds", stopped: "no way to check saving", isPublic: false });
    expect(repair.familyUrl).toMatch(/^\/family\/the-shop-[a-f0-9]{32}$/);
    // A page opened later gets the whole story too.
    expect((await follow(site, id)).filter((event) => event.type === "attempt")).toHaveLength(2);

    const name = repair.familyUrl.split("/").pop();
    expect(await (await site.get(`/api/family?name=${name}`)).json()).toMatchObject({ title: "The shop" });
    const page = await connect(site, `family=${name}`, {});
    await page.shows("SHOP LEDGER");
    await page.close();

    // Strangers learn nothing about it.
    expect((await site.get(`/api/repairs/${id}`)).status).toBe(404);
    expect((await site.get(`/api/repairs/${id}/events`)).status).toBe(404);
    expect(await (await site.get("/api/repairs")).json()).toEqual([]);
    expect(site.failures).toEqual([]);
  }, 120_000);

  test("strangers are refused, whatever they ask for", async () => {
    const stranger = { origin: site.url };
    expect((await site.post("/api/disks", new FormData(), stranger)).status).toBe(401);
    expect((await site.post("/api/repairs", {}, stranger)).status).toBe(401);
    expect((await site.get("/api/owner")).status).toBe(401);
    // Another site can't use the owner's sign-in.
    expect((await site.post("/api/repairs", {}, { ...site.asOwner, origin: "https://evil.example" })).status).toBe(403);
    expect((await site.post("/api/repairs", {}, { "x-owner": "yes" })).status).toBe(403);
  });

  test("the owner stays signed in for a while, and can sign out", async () => {
    const signedIn = await site.post("/api/session", {});
    const cookie = signedIn.headers.get("set-cookie")!;
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    const mine = { cookie: cookie.split(";")[0]!, origin: site.url };
    expect((await site.get("/api/owner", mine)).status).toBe(200);
    expect((await fetch(`${site.url}/api/session`, { method: "DELETE", headers: mine })).status).toBe(200);
    expect((await site.get("/api/owner", mine)).status).toBe(401);
    expect((await site.get("/api/owner", { cookie: "attic-owner=made-up" })).status).toBe(401);
  });

  test("bad uploads and bad requests get a plain answer", async () => {
    expect((await site.post("/api/disks", new FormData())).status).toBe(400);
    const form = new FormData();
    form.append("../../etc/passwd", new Blob(["x"]));
    const refused = await site.post("/api/disks", form);
    expect(refused.status).toBe(422);
    expect((await refused.json()).error).toContain("outside its own folder");
    expect((await site.post("/api/repairs", "x".repeat(20_000))).status).toBe(400);
    const body = { disk: crypto.randomUUID(), program: "A.COM", title: "x", story: "", savesNothing: false };
    expect((await site.post("/api/repairs", body)).status).toBe(404);
    for (const path of ["/api/nothing", "/api/repairs/not-an-id", "/api/family?name=../disks", "/api/family?name=x", "/missing.js"]) {
      expect([401, 404]).toContain((await site.get(path)).status);
    }
  });

  test("a live machine is only for this site, for programs on the shelf", async () => {
    await site.shelve("LEDGER");
    const cookie = await visitorCookie(site);
    const upgrade = { connection: "Upgrade", upgrade: "websocket", "sec-websocket-version": "13", "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==" };
    const ask = async (query: string, headers: Record<string, string>) => (await site.get(`/api/live?${query}`, { ...upgrade, ...headers })).status;
    expect(await ask("shelf=ledger", { cookie })).toBe(403);
    expect(await ask("shelf=ledger", { cookie, origin: "https://evil.example" })).toBe(403);
    expect(await ask("shelf=ledger", { origin: site.url })).toBe(404);
    expect(await ask("shelf=ledger", { origin: site.url, cookie: "attic-visitor=../../disks" })).toBe(404);
    expect(await ask("shelf=other", { origin: site.url, cookie })).toBe(404);
    expect(await ask("shelf=..", { origin: site.url, cookie })).toBe(404);
    expect(await ask("family=guess", { origin: site.url, cookie })).toBe(404);
  });
});

test("many visitors at once: the limits hold, and nothing leaks", async () => {
  const site = await startSite({ ATTIC_MACHINES: "2", ATTIC_VISITS_PER_DAY: "4" });
  try {
    await site.shelve("LEDGER");
    const cookies = await Promise.all(Array.from({ length: 8 }, () => visitorCookie(site)));
    expect(new Set(cookies).size).toBe(8);
    const upgraded = await Promise.all(cookies.map((cookie) => connect(site, "shelf=ledger", { cookie })));
    const results = await Promise.all(upgraded.map(async (page) => {
      await page.until("a screen or an end", () => page.seen.pictures > 0 || page.seen.over !== null || page.socket.readyState === WebSocket.CLOSED);
      return page.seen.pictures > 0 ? "running" : (page.seen.over ?? "refused");
    }));
    // Four a day were let in, and two of those found a free computer. The other four are told why.
    expect(results.toSorted()).toEqual(["full", "full", "limit", "limit", "limit", "limit", "running", "running"]);
    expect(site.live.running).toBe(2);
    await Promise.all(upgraded.map((page) => page.close()));

    const flood = await Promise.all(Array.from({ length: 400 }, async () => (await site.get("/api/shelf")).status));
    expect(flood.filter((status) => status === 200).length).toBeLessThanOrEqual(300);
    expect(flood).toContain(429);
    // The health check must keep working during a flood, or the site would be restarted.
    expect((await site.get("/api/health")).status).toBe(200);
    expect(site.failures).toEqual([]);
  } finally {
    await site.close();
  }
}, 120_000);
