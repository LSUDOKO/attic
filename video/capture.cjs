// Films a running Attic. Everything lands in public/capture, which git ignores.
// node capture.cjs [address], for example: node capture.cjs http://localhost:8222
const { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { chromium } = require("playwright");

const base = (process.argv[2] ?? "http://localhost:8222").replace(/\/$/, "");
const out = join(__dirname, "public/capture");
const NAME = "maria";

const get = async (path) => {
  const answer = await fetch(base + path);
  if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
  return answer.json();
};
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Takes pictures as fast as the browser allows, and notes when each one was taken. */
function film(target, folder, { slow = 1, ...options } = {}) {
  mkdirSync(join(out, folder), { recursive: true });
  const start = Date.now();
  const since = (at) => Math.round((at - start) / slow);
  const shots = [], marks = {};
  let rolling = false, last = null, roll = Promise.resolve();
  const go = () => {
    rolling = true;
    roll = (async () => {
      while (rolling) {
        const at = since(Date.now());
        const picture = await target.screenshot({ animations: "allow", caret: "initial", ...options });
        if (last?.equals(picture)) continue;
        const file = `capture/${folder}/${String(shots.length).padStart(4, "0")}.${options.type ?? "png"}`;
        writeFileSync(join(__dirname, "public", file), picture);
        shots.push({ at, file });
        last = picture;
      }
    })();
    roll.catch(() => {});
  };
  const hold = () => {
    rolling = false;
    return roll;
  };
  go();
  return {
    mark: (name, at = Date.now()) => (marks[name] = since(at)),
    go,
    hold,
    async stop() {
      await hold();
      return { shots, marks, ms: since(Date.now()) };
    },
  };
}

/** Where things are on the page, so that the video can move in on them. */
const boxes = (page, wanted) => page.evaluate((wanted) => Object.fromEntries(Object.entries(wanted).map(([name, [selector, index]]) => {
  const found = [...document.querySelectorAll(selector)].at(index);
  if (!found) throw new Error(`${selector} is not on ${location.pathname}`);
  const { x, y, width, height } = found.getBoundingClientRect();
  return [name, { x, y: y + scrollY, width, height }];
})), wanted);

async function still(page, name, wanted = {}) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: true });
  const size = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }));
  return { file: `capture/${name}.png`, ...size, boxes: await boxes(page, wanted) };
}

(async () => {
  const shelf = await get("/api/shelf").catch((error) => {
    throw new Error(`No Attic answers at ${base}. Start one first. (${error.message})`);
  });
  const program = (slug) => {
    const found = shelf.find((each) => each.slug === slug);
    if (!found?.repairId) throw new Error(`${slug} is not on this shelf, or has no repair.`);
    return found;
  };
  const broken = program("shop-ledger-too-fast"), ledger = program("shop-ledger");
  const { repair, attempts } = await get(`/api/repairs/${broken.repairId}`);

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(join(__dirname, "../src/web/fonts"), join(out, "fonts"), { recursive: true });

  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const context = await browser.newContext({ viewport: { width: 1312, height: 1080 }, deviceScaleFactor: 2, locale: "en-GB" });
  const page = await context.newPage();

  // The stills are whole pages, so nothing may be waiting for a scroll or halfway through switching on.
  await page.emulateMedia({ reducedMotion: "reduce" });
  console.log("The start page");
  await page.goto(base);
  await page.waitForSelector(".rounds");
  await sleep(800);
  const home = await still(page, "home", { title: ["h1", 0] });

  console.log("The proof");
  await page.goto(`${base}/proof/${broken.repairId}`);
  await page.waitForSelector(".rounds");
  await sleep(800);
  const proof = await still(page, "proof", { title: ["h1", 0], first: [".rounds", 0], second: [".rounds", 1] });

  console.log("The results");
  await page.goto(`${base}/results`);
  await page.waitForSelector("table");
  await sleep(800);
  const results = await still(page, "results", { counts: ["table", 0], every: ["table", 1], short: ["table", 2] });

  console.log("The repair, played back by its own page");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // The rollback lasts under a second, too short to film. So the page's clock runs slower, and the times are divided again.
  const SLOW = 5;
  await page.addInitScript((slow) => {
    const real = window.setTimeout;
    window.setTimeout = (then, ms, ...rest) => real(then, (ms ?? 0) * slow, ...rest);
    addEventListener("animationstart", () => document.getAnimations().forEach((each) => each.updatePlaybackRate(1 / slow)));
  }, SLOW);
  await page.goto(`${base}/repair/${broken.repairId}`);
  const watch = page.getByRole("button", { name: "Watch the repair" });
  await watch.waitFor();
  await sleep(500);
  // The heading above it changes height, so only this part is filmed.
  const reel = film(page.locator(".repair"), "repair", { slow: SLOW });
  await sleep(300);
  // The page itself notes when its caption changes, because this script is busy taking pictures.
  await page.evaluate(() => {
    // The caption is a new element once the replay starts, so the whole part is watched.
    const words = () => [".playing .label", ".playing .caption"].map((part) => document.querySelector(`.repair-screen ${part}`)?.textContent ?? "").join(" ");
    window.changes = [{ words: "", at: Date.now() }];
    new MutationObserver(() => window.changes.at(-1).words === words() || window.changes.push({ words: words(), at: Date.now() })).observe(document.querySelector(".repair"), { childList: true, characterData: true, subtree: true });
    [...document.querySelectorAll("button")].find((button) => button.textContent === "Watch the repair").click();
  });
  await page.locator(".repair-screen .caption", { hasText: "its first screen" }).waitFor({ timeout: 90_000 });
  await watch.waitFor({ timeout: 90_000 });
  const changes = await page.evaluate(() => window.changes);
  const seen = (words) => {
    const change = changes.find((change) => change.words.includes(words));
    if (!change) throw new Error(`The replay never showed "${words}".`);
    return change.at;
  };
  reel.mark("play", changes[0].at);
  reel.mark("second", seen("Attempt 2"));
  reel.mark("rollback", seen("Rolling back"));
  reel.mark("firstScreen", seen("its first screen"));
  reel.mark("done", changes.at(-1).at);
  await sleep(1_500 * SLOW);
  const repairFilm = await reel.stop();

  console.log("The program, used by hand");
  const visit = await browser.newContext({ viewport: { width: 1600, height: 1200 }, locale: "en-GB" });
  const desk = await visit.newPage();
  const shows = (words) => desk.waitForFunction((words) => document.querySelector(".machine-screen pre")?.textContent.includes(words), words, { timeout: 30_000 });
  await desk.goto(`${base}/play/${ledger.slug}`);
  await shows("Choose:");
  await sleep(500);
  const machine = await boxes(desk, { screen: [".machine-screen", 0] });
  const use = film(desk, "play");
  await sleep(1_200);
  use.mark("typing");
  await desk.keyboard.type("1", { delay: 80 });
  await shows("Customer name:");
  await sleep(600);
  for (const letter of NAME) {
    await desk.keyboard.type(letter, { delay: 80 });
    await sleep(170);
  }
  await shows(NAME);
  await sleep(500);
  await desk.keyboard.press("Enter", { delay: 80 });
  await shows("Record saved");
  use.mark("saved");
  await desk.waitForFunction(() => document.querySelector(".saved")?.textContent.includes("Your work is saved"));
  await sleep(2_600);
  // A picture taken while the page changes never finishes.
  await use.hold();
  use.mark("reload");
  await desk.reload({ waitUntil: "commit" });
  use.go();
  await shows("Press a key");
  use.mark("back");
  await sleep(1_800);
  await desk.keyboard.press("Enter", { delay: 80 });
  await shows("Choose:");
  await sleep(900);
  use.mark("list");
  await desk.keyboard.type("2", { delay: 80 });
  await shows("Records on file:");
  await shows(NAME);
  use.mark("found");
  await sleep(3_000);
  const playFilm = { ...(await use.stop()), ...machine };
  await browser.close();

  // The words and numbers of the film come from the records, not from the person editing it.
  const round = attempts.at(-1).proof.rounds[0];
  writeFileSync(join(out, "crash.png"), Buffer.from(attempts[0].evidence.screens.at(-1).png, "base64"));
  writeFileSync(join(out, "works.png"), Buffer.from(round.open.screens.at(-1).png, "base64"));
  const measured = JSON.parse(readFileSync(join(__dirname, "../docs/evaluation.json"), "utf8"));
  const count = (kind, verdict) => measured.rows.filter((row) => row[kind].verdict === verdict).length;
  const facts = {
    repaired: { title: broken.title, startedAt: repair.startedAt, seconds: Math.round((repair.finishedAt - repair.startedAt) / 1000), verdict: repair.verdict,
      attempts: attempts.map(({ number, verdict, kept, decidedBy, change, tookMs }) => ({ number, verdict, kept, decidedBy, change, tookMs })), words: attempts.at(-1).proof.rounds.map(({ token }) => token) },
    name: NAME,
    measured: { programs: measured.rows.length, model: measured.model, short: measured.rows.filter((row) => row.fixes.verdict !== row.goal && row.fixes.verdict !== "remembers").length,
      counts: ["remembers", "responds", "starts", "dead"].map((verdict) => ({ verdict, before: count("defaults", verdict), after: count("fixes", verdict) })) },
  };
  writeFileSync(join(out, "manifest.json"), JSON.stringify({ from: base, takenAt: new Date().toISOString(), facts, home, proof, results, repair: repairFilm, play: playFilm }, null, 1));
  console.log(`Done. ${repairFilm.shots.length} pictures of the repair, ${playFilm.shots.length} of the program in use.`);
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
