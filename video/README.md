# The demo video

About 75 seconds, 1920x1080, 30 frames a second, made with [Remotion](https://www.remotion.dev). Every page and every old screen in it is a picture taken from a running Attic. The computer on the first and last card is drawn, but its screen is from a recorded repair.

There is no voice and no music, because we have no licensed audio.

## Make it again

You need Bun, Node 22 and a running Attic whose shelf has been seeded (`bun ops/seed-shelf.ts`). Start it from the main folder with `ATTIC_LOCAL_OWNER=1 bun src/main.ts`, then:

```bash
cd video && bun install --frozen-lockfile
bun run capture http://localhost:8080    # about half a minute, writes public/capture
bun run render                           # a few minutes, writes out/attic-demo.mp4
```

- `bun run studio` shows the video in a browser while you edit it.
- If Playwright has no browser yet, run `bunx playwright install chromium`, or set `CHROME=/path/to/chrome`.
- Remotion downloads its own headless Chrome the first time. To use one you have, add `--browser-executable=/path/to/chrome-headless-shell` to the render command.
- Git ignores `public/capture` and `out`. The bitmap font comes from `src/web/fonts`.

## What each part is

| Part | Where it comes from |
|---|---|
| The repair | The repair page's own "Watch the repair", for `shop-ledger-too-fast`. It is not at real speed, and the video says so |
| The proof | The proof page of the same repair |
| The program in use | `/play/shop-ledger`, typed by the script and shown at real speed. A reload joins the same running computer again. The full restart is in the proof |
| The results | The `/results` page. The numbers in the captions are counted from `docs/evaluation.json` |

## After the deploy

1. In `src/text.ts`, change `end.status` to what was really seen, and put the public address in `end.address`.
2. In the same file, change the notes that say "on a test computer" and "No model was used" if they are no longer true.
3. Run `bun run capture https://[address]`, then `bun run render`.
4. Film these yourself and add them. We don't have them: the real disk in a hand, it failing on a modern computer, and the person who used it.

## Remotion's licence

Remotion is not open source. Its licence lets an individual, a for-profit organization with up to 3 employees, or a non-profit use it for free; others need a company licence.
Read `node_modules/remotion/LICENSE.md` before you use this folder at work. None of it is in Attic itself.
