import { afterEach, expect, test } from "bun:test";
import { type Site, startSite } from "./site";

let site: Site | undefined;
afterEach(async () => {
  await site?.close();
  site = undefined;
});

test("the page is told the real limits, whatever they were set to", async () => {
  site = await startSite({ ATTIC_VISITS_PER_DAY: "7", ATTIC_MACHINES: "2" });
  const { limits } = await (await site.get("/api/settings")).json();
  expect(limits).toEqual({ visitMinutes: 10, familyHours: 4, visitsPerDay: 7, machines: 2, attempts: 12, repairMinutes: 10 });
});

test("the limits page quotes what the live computer really says", async () => {
  const [about, machine] = await Promise.all(["About", "Machine"].map((name) => Bun.file(new URL(`../src/web/pages/${name}.tsx`, import.meta.url)).text()));
  const quotes = [...about!.matchAll(/“([^”{]+)”/g)].map(([, words]) => words!);
  expect(quotes.length).toBeGreaterThanOrEqual(3);
  for (const words of quotes) expect(machine, words).toContain(words);
});
