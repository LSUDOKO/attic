# Attic

**Your family's old program still has its disk. Nothing opens it any more. Attic gets it running again, and won't say "fixed" until it has proved it.**

![The page of a finished repair. The program is Doszip Commander, a free DOS file manager. The AI model's first way to test saving failed. Its second one says: saving the text made the program add a backup file to the list, so the file we wanted moved down one place.](docs/screenshots/readme-model.png)

*A real repair of a free DOS program that other people wrote, recorded on January 1, 2027. Nobody told Attic how this file manager saves. The model's first idea failed. Then it saw that a backup file had pushed its note one line down the list, and the second idea was proved.*

A shop's billing software. A school project. A game somebody's uncle wrote in 1993. Attic is a personal agent for whoever still has that disk:

1. It starts the program on a rebuilt old computer and reads the screen.
2. When the program crashes, Attic goes back to the clean disk, changes **one** thing and tries again.
3. When it runs, **code** types a random word into it, saves, throws that computer away, starts a new one from the disk and looks for the word. Twice.
4. The family gets the program in a browser, at a private link. What they type is still there next year.

An AI model may suggest what to try. It never decides that a program works, and it never sees the word.

**Status, January 1, 2027.** All of this runs today on one computer, with a real model: Claude Opus 5.6, asked through Claude Code. It has **not run on Fly.io yet**. That code is tested against a stand-in, built from Fly.io's published API description. Sign-in, voice, repair memory and Box have met only stand-ins too. No family's own disk has been through it.

## The result

30 free DOS programs that other people wrote. Every one of them is in [docs/EVALUATION.md](docs/EVALUATION.md), with the ones that fell short.

@@TABLE@@

## Try it

You need [Bun](https://bun.sh) 1.4.4 or later, and no keys.

```bash
bun install --frozen-lockfile
bun ops/seed-shelf.ts                  # two real repairs, under a minute on our machine
ATTIC_LOCAL_OWNER=1 bun src/main.ts    # then open http://localhost:8080
```

- **Repairs** plays back how a program was brought back, with each rollback. **See the proof** shows the word before and after the restart.
- **Shelf** is where anyone uses a repaired program, with no sign-in.
- **Bring a disk** takes files, a folder, a `.zip` or a floppy image. `ATTIC_LOCAL_OWNER=1` opens that page without sign-in, for this computer only.
- For seven free old programs on the shelf too, first run `bun corpus/download.ts mined tde bwbasic eliza foxcalc sudoku86 vitetris`. With a model, add `doszip fed`.

With an API key, or Claude Code on the same computer, a model helps too. See [.env.example](.env.example) and [ops/claude-code-model.ts](ops/claude-code-model.ts).

## Why it needs Sprites

A repair is crash, go back, try again. That is what a Sprite's checkpoints are for.

| Sprite feature | What Attic does with it |
|---|---|
| Checkpoint and restore | Saves the old computer before the first change, and goes back to it before each attempt |
| Fork | Turns the repaired computer into the family's own copy |
| Sleep and wake | The family's computer sleeps until someone opens the link |
| Persistent disk | Records typed today are there next year |
| Network rules | Unknown old files run on a Sprite that can't reach the internet |
| Service grants | Only the website's Sprite can talk to the one that runs them |

| Connector | Job | Without it |
|---|---|---|
| Sprites API (custom API) | Checkpoint, restore and fork, with the token on no Sprite | Needed |
| Anthropic | Reads the evidence, suggests one change, or how to save a record | Known fixes only |
| Deepgram | The owner says what they remember, and hears the report | Typing and reading |
| Pinecone | Remembers which change got past which failure | Each repair starts fresh |
| Box | Keeps the old disk safe, with each table as a spreadsheet | Download the files instead |

## A rollback

![A finished repair. Attempts 1 and 2 crash with "Runtime error 200". Attempt 2 is rolled back. Attempt 3 slows the computer down, and the program saves a random word and finds it again after a restart.](docs/screenshots/readme-repair.png)

*Our own test program, with a real old fault that we gave it on purpose: it measures the computer, and a fast one makes it divide by zero. The second attempt didn't help, so it was undone.*

## How it stays honest

- Four results: `dead`, `starts`, `responds` and `remembers`. Code gives them, and only `remembers` counts as fixed.
- The screen is read exactly, by comparing each cell with the PC's own font. No AI vision.
- The model gets no tools. It returns one change from a closed list, or a way to test saving, or it gives up and says why.
- Words on an old screen are evidence, never instructions.
- The limit is 12 attempts or 10 minutes. Every attempt is written down, with the ones that didn't help.
- The originals are kept read-only.

![The proof page. Two rounds, each with a different random word, on the screen before the restart and again on a new computer after it.](docs/screenshots/readme-proof.png)

[JUDGES.md](JUDGES.md) has one command for each claim.

## What it can't do

- Windows programs. Attic recognises them and says so.
- Get around copy protection. It never tries.
- Prove saving in a program that opens DOS while it saves, even an honest one.
- Tell a saved record from a remembered "last search". The proof could be fooled that way.

## Map of the repo

| Folder | What is in it |
|---|---|
| `src/engine` | Starts an old computer, reads its screen, presses its keys |
| `src/intake` | Opens disks, zips and folders, and finds the programs |
| `src/repair` | The loop, the known fixes, the model, the verdict and the proof |
| `src/workshop` | Checkpoint, restore and hand-over, for one computer and for Sprites |
| `src/server`, `src/web` | The website |
| `src/voice`, `src/export` | Speech in and out, tables as CSV, files to Box |
| `corpus` | The list of 30 programs and the evaluation. The programs themselves are not in the repo |
| `tests`, `e2e` | Tests, with small DOS programs that we wrote to fail in known ways |
| `ops` | Fills the shelf, and deploys to Fly.io |
| `video` | The demo video, made with Remotion from recordings of the running app |

More: [architecture](docs/ARCHITECTURE.md), [background and decisions](docs/BACKGROUND.md), [running DOS inside Bun](docs/ENGINE-NOTES.md), [Fly.io setup](docs/SPRITES.md), [design](docs/DESIGN.md).

Built for [Fly.io Hack-mas](https://fly.io/hackmas/), December 26, 2026 to January 1, 2027.

## Licence

[GPL-2.0](LICENSE), because Attic is built on the GPL-2.0 [`emulators`](https://www.npmjs.com/package/emulators) package from js-dos. The memory helper [CWSDPMI](src/engine/cwsdpmi/README.md) and the [Atkinson Hyperlegible](src/web/fonts/atkinson-LICENSE.txt) font are not ours and keep their own terms.
