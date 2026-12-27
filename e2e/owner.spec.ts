import { expect, test } from "@playwright/test";
import { checkPage } from "./check";

const STEPS = "wait Choose:\ntype 1\nwait Customer name:\ntype WORD\npress enter\nwait Record saved";

test("the owner brings a disk, watches the repair, and gets a private computer that remembers", async ({ page }, { project }) => {
  test.setTimeout(240_000);
  const title = `Mum's customers ${project.name}`;
  await page.goto("/");
  await page.getByRole("link", { name: "Bring a disk" }).click();
  await page.getByLabel("Choose files").setInputFiles("tests/programs/FOLDER.COM");
  await expect(page.getByText("1 file, 1 DOS program.")).toBeVisible();
  await page.getByLabel("What did you call it?").fill(title);
  await page.getByLabel("What do you remember about it?").fill("A test, not a real story.");
  await page.getByText("I know which keys save a record").click();
  await page.getByLabel("To save a new record").fill(STEPS);
  await page.getByLabel("To find it again after a restart").fill("wait Choose:\ntype 2\nwait Records on file:");
  await checkPage(page);
  // Attic repairs one program at a time, and the test on the other screen size may be first.
  await expect(async () => {
    await page.getByRole("button", { name: "Start the repair" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title, { timeout: 3_000 });
  }).toPass({ timeout: 90_000 });

  const use = page.getByRole("link", { name: "Use it" });
  await expect(use).toBeVisible({ timeout: 120_000 });
  await expect(page.locator(".tag")).toHaveCount(2);
  await expect(page.locator("header .result")).toHaveText(/Remembers/i);
  await use.click();
  await expect(page).toHaveURL(/\/family\/[a-z0-9-]{20,}$/);
  await expect(page.locator(".machine-screen pre")).toContainText("Choose:");
  await page.getByText("Take your files home").click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "FOLDER.COM" }).click()]);
  expect(file.suggestedFilename()).toBe("FOLDER.COM");
  await checkPage(page);

  // Nobody else can find it.
  const others = await page.request.get("/api/shelf");
  expect(JSON.stringify(await others.json())).not.toContain("Mum's customers");
});

test("a disk without a DOS program is explained, not repaired", async ({ page }) => {
  await page.goto("/owner");
  await page.getByLabel("Choose files").setInputFiles({ name: "LETTER.TXT", mimeType: "text/plain", buffer: Buffer.from("Dear all") });
  await expect(page.getByText("There is no DOS program on this disk")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start the repair" })).toHaveCount(0);
});
