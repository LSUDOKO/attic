import { expect, test } from "@playwright/test";
import { checkPage } from "./check";

// Chrome's own pretend microphone, which beeps.
test.use({ launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] } });

test("a visitor says a word, sees it, and can still change it before anything happens", async ({ page }) => {
  let sent = { type: "", bytes: 0 };
  const asked: string[] = [];
  page.on("request", (request) => request.method() === "POST" && asked.push(new URL(request.url()).pathname));
  // Voice is off in these tests, so the answers of Deepgram's side are made up here. tests/voice.test.ts has the real route.
  await page.route("**/api/settings", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), voice: true } });
  });
  let text = "";
  await page.route("**/api/shelf/hear-word", (route) => {
    sent = { type: route.request().headers()["content-type"] ?? "", bytes: route.request().postDataBuffer()?.length ?? 0 };
    return route.fulfill({ json: { text } });
  });
  await page.goto("/");
  const word = page.getByLabel("Your word");
  await expect(page.getByText("The recording goes to Deepgram")).toBeVisible();

  await page.getByRole("button", { name: "Say your word" }).click();
  await page.getByRole("button", { name: "I said it" }).click();
  await expect(page.getByText("No word of 3 to 8 letters was heard.")).toBeVisible();
  await expect(word).toHaveValue("");

  text = "MOTHY";
  await page.getByRole("button", { name: "Say your word" }).click();
  await expect(page.getByText("Listening.")).toBeVisible();
  // Nobody presses stop. It ends by itself after four seconds.
  await expect(word).toHaveValue("MOTHY");
  await expect(page.getByText("She heard MOTHY. You can still change it.")).toBeVisible();
  expect(sent.type).toMatch(/^audio\//);
  expect(sent.bytes).toBeGreaterThan(1_000);
  expect(sent.bytes).toBeLessThan(200 * 1024);
  await word.fill("WOOL");
  await expect(word).toHaveValue("WOOL");
  expect(asked).toEqual(["/api/shelf/hear-word", "/api/shelf/hear-word"]);
  await checkPage(page);
  await page.locator(".your-word").screenshot({ path: test.info().outputPath("say-your-word.png") });

  await page.goto("/box");
  await expect(page.getByRole("heading", { name: "Tell her what you remember" })).toBeVisible();
  await expect(page.getByText("Listen first.mp3")).toBeVisible();
  await checkPage(page);
  await page.locator(".pair").screenshot({ path: test.info().outputPath("voice-note.png") });
});
