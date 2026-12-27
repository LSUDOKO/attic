import { expect, type Page, test } from "@playwright/test";

/** What the old computer shows, as a screen reader would hear it. */
const shows = (page: Page, words: string | RegExp) => expect(page.locator(".machine-screen pre")).toContainText(words);

async function type(page: Page, words: string) {
  if (await page.locator(".touch").isVisible()) {
    await page.getByRole("button", { name: "Show my keyboard" }).click();
    await page.keyboard.insertText(words);
  } else await page.keyboard.type(words, { delay: 60 });
}
async function enter(page: Page) {
  if (await page.locator(".touch").isVisible()) await page.getByRole("button", { name: "Enter", exact: true }).click();
  else await page.keyboard.press("Enter", { delay: 60 });
}

test("a visitor opens a program from the start page in under a minute, and it remembers a record", async ({ page }) => {
  const began = Date.now();
  await page.goto("/");
  await page.getByRole("link", { name: "Use it" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shop Ledger");
  await shows(page, "Choose:");
  expect(Date.now() - began).toBeLessThan(60_000);

  // Small letters, because the test keyboard does not hold Shift.
  const name = `maria${Math.floor(Math.random() * 900 + 100)}`;
  await type(page, "1");
  await shows(page, "Customer name:");
  await type(page, name);
  await shows(page, name);
  await enter(page);
  await shows(page, "Record saved");
  await expect(page.locator(".saved")).toContainText("Your work is saved");

  await page.reload();
  await shows(page, "Press a key");
  await enter(page);
  await shows(page, "Choose:");
  await type(page, "2");
  await shows(page, new RegExp(`Records on file:[^]*${name}`));
});

test("a lost connection comes back to the same computer", async ({ page, context }) => {
  await page.addInitScript(() => {
    const Real = window.WebSocket;
    window.WebSocket = class extends Real {
      constructor(...parts: ConstructorParameters<typeof WebSocket>) {
        super(...parts);
        (window as unknown as { line: WebSocket }).line = this;
      }
    };
  });
  await page.goto("/play/shop-ledger");
  await shows(page, "Choose:");
  await type(page, "1");
  await shows(page, "Customer name:");
  await page.evaluate(() => (window as unknown as { line: WebSocket }).line.close());
  await expect(page.locator(".saved")).toContainText("The connection was lost");
  await expect(page.locator(".saved")).not.toContainText("The connection was lost");
  // A computer that had been started again would ask to choose.
  await shows(page, "Customer name:");
  await context.close();
});

test("the keyboard can leave the old computer", async ({ page, isMobile }) => {
  test.skip(isMobile, "A phone has no Escape key to press.");
  await page.goto("/play/shop-ledger");
  await shows(page, "Choose:");
  await expect(page.getByRole("application")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("application")).toBeFocused();
  await page.keyboard.press("Shift+Escape");
  await expect(page.getByRole("application")).not.toBeFocused();
  await expect(page.getByText("Select the screen to type on it.")).toBeVisible();
});

test("the old computer fills the window, still gets the keys, and gives the page back", async ({ page, isMobile }) => {
  test.skip(isMobile, "A phone has no Escape key to press.");
  await page.goto("/play/shop-ledger");
  await shows(page, "Choose:");
  await page.getByRole("button", { name: "Fill the window" }).click();
  await expect(page.getByRole("button", { name: "Leave the full window" })).toBeAttached();
  await expect(page.getByRole("application")).toBeFocused();
  await type(page, "1");
  await shows(page, "Customer name:");
  await page.keyboard.press("Shift+Escape");
  await expect(page.getByRole("button", { name: "Fill the window" })).toBeVisible();
  await expect(page.getByRole("application")).not.toBeFocused();
});

test("a visitor sees the time left, and paper gets the screen and nothing else", async ({ page }) => {
  await page.goto("/play/shop-ledger");
  await shows(page, "Choose:");
  await expect(page.getByText(/^About \d+ minutes left\.$/)).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".paper")).toContainText("Shop Ledger, ");
  await expect(page.locator(".paper pre")).toContainText("Choose:");
  await expect(page.getByRole("heading", { level: 1 })).toBeHidden();
});
