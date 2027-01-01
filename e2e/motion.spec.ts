import { expect, test } from "@playwright/test";

const moving = () => document.getAnimations().filter(({ playState }) => playState === "running").length;

test("Mothilda sews while the page is scrolled, and the page never gets wider than the screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Mended, and yours to try" })).toBeAttached();
  const seam = page.locator(".seam").first();
  const moth = seam.locator(".seam-moth");
  const to = (part: number) => seam.evaluate((element, part) => scrollTo(0, element.getBoundingClientRect().top + scrollY - innerHeight * part), part);
  const left = () => moth.evaluate((element) => element.getBoundingClientRect().left / innerWidth);
  await to(0.85);
  await expect.poll(left).toBeGreaterThan(0.6);
  await to(0.2);
  await expect.poll(left).toBeLessThan(0.2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("a visitor who asked for less motion gets the finished page, and nothing on it moves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Mended, and yours to try" })).toBeAttached();
  expect(await page.evaluate(moving)).toBe(0);
  expect(await page.locator(".seam-moth").first().evaluate((element) => element.getBoundingClientRect().left / innerWidth)).toBeLessThan(0.1);
  await expect(page.locator(".flakes i").first()).toHaveCSS("opacity", "0");
});

test("what starts by itself has ended after five seconds", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // The ones that follow the scroll bar stand still with it.
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((each) => each.timeline === document.timeline && each.playState === "running").length), { timeout: 6_000 }).toBe(0);
});
