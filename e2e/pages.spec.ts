import { expect, type Page, test } from "@playwright/test";
import { checkPage } from "./check";

const openRepair = async (page: Page) => {
  const [item] = await (await page.request.get("/api/shelf")).json();
  return item.repairId as string;
};

for (const [name, address, heading] of [
  ["start", () => "/", "Moths eat holes. This one mends them."],
  ["shelf", () => "/shelf", "Try a program"],
  ["play", () => "/play/shop-ledger", "Shop Ledger"],
  ["repairs", () => "/repairs", "Repairs"],
  ["repair", (id: string) => `/repair/${id}`, "Shop Ledger"],
  ["proof", (id: string) => `/proof/${id}`, /Shop Ledger/],
  ["results", () => "/results", "Measured results"],
  ["box", () => "/box", "Old disks in, mended disks out"],
  ["about", () => "/about", "What Attic keeps, and its limits"],
  ["owner", () => "/owner", "Bring a disk"],
  ["wrong address", () => "/nothing-here", "There is no page at this address"],
] as const) {
  test(`the ${name} page has no accessibility problem, no error and no sideways scrolling`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(address(await openRepair(page)));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page.locator('[aria-busy="true"], .waiting')).toHaveCount(0);
    await checkPage(page);
    expect(errors.filter((each) => !(name === "wrong address" && each.includes("404")))).toEqual([]);
  });
}

test("a visitor watches the recorded repair and reads the proof", async ({ page }) => {
  await page.goto(`/repair/${await openRepair(page)}`);
  await expect(page.getByText(/Recorded from a real repair on/)).toBeVisible();
  await page.getByRole("button", { name: "Watch the repair" }).click();
  await expect(page.getByText("Playing the recording")).toBeVisible();
  await expect(page.locator(".tag")).toHaveCount(1);
  await page.getByRole("button", { name: "Skip to the end" }).click();
  await expect(page.locator(".tag")).toHaveCount(2);
  await page.getByRole("link", { name: "See the proof" }).click();
  await expect(page.locator(".rounds")).toHaveCount(2);
});

test("the keyboard alone can pause the recording and step through the attempts", async ({ page }) => {
  await page.goto(`/repair/${await openRepair(page)}`);
  await page.getByRole("button", { name: "Watch the repair" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Pause" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Attempt 1 of 2")).toBeVisible();
  await page.getByRole("button", { name: "Next attempt" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Attempt 2 of 2")).toBeVisible();
  await expect(page.locator(".tag")).toHaveCount(2);
  await checkPage(page);
  await page.getByRole("button", { name: "Skip to the end" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Watch the repair" })).toBeFocused();
});

test("the repairs are cards that can be read", async ({ page }) => {
  await page.goto("/repairs");
  const card = page.locator("main li").first();
  const [whole, picture] = [(await card.boundingBox())!, (await card.locator("img").boundingBox())!];
  expect(picture.width).toBeGreaterThan(whole.width * 0.8);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("the start page's link plays the repair", async ({ page }) => {
  await page.goto(`/repair/${await openRepair(page)}#watch`);
  await expect(page.getByText("Playing the recording")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pause" })).toBeInViewport();
});
