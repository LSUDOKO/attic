# Attic

**A personal agent that gets a family's dead old DOS program running again, and keeps the computer it runs on at a private link.**

![A finished repair. Attempts 1 and 2 crash with "Runtime error 200". Attempt 2 is rolled back. Attempt 3 slows the computer down, and the program saves a random word and finds it again after a restart.](docs/screenshots/readme-repair.png)

*A real repair, recorded on December 27, 2026. The program is our own test program, and we gave it this old fault on purpose.*

Attic never calls a program fixed because an AI model says so. Code types a random word into the program, saves it, throws the computer away, starts a new one from the disk and looks for the word. It does this twice.

Built for [Fly.io Hack-mas](https://fly.io/hackmas/), December 26, 2026 to January 1, 2027.

- **Live:** [public link, after the deploy]
- **Whose disk it was:** [who, which program, which years]
- **Check our claims:** [JUDGES.md](JUDGES.md) has a command for each one

## What works, and what has not been tried

**Works today, on one computer:**

- Bring files, a folder, a `.zip` or a floppy image. Attic finds the DOS programs, and keeps the originals read-only
- The repair loop, with a rollback after each attempt that didn't help
- Proof of life, with the exact keys and the screens before and after
- The repaired program in the browser, with a keyboard. What you save is there when you come back
- A shelf of programs that visitors use with no sign-in, within limits
- The family can take their files home, and old `.dbf` tables as CSV
- The live computer can fill the window, says how much time a visitor has left, and prints what is on its screen
- The site shows the measured results below, with every program that fell short, at `/results`
- The owner can see their repairs and delete one, with the disk they brought and the family's copy
- A page that says what Attic keeps, what it sends to other companies, and its limits, at `/about`
- The repair recording can be paused and stepped through, and a rollback is shown as one
- A 3D old computer around the screen, and the shelf as boxed software. With reduced motion nothing moves

**Written, but tested only against stand-ins:**

- Fly.io Sprites. **Attic has not run on Fly.io yet**
- The AI model. No real model has been asked, so every repair so far used the table of known fixes
- Sign-in (Clerk), voice (Deepgram) and error reports (Sentry). None has met the real service
- A repair memory through the Pinecone connector, and sending the family's files to Box. Both are off unless set up, and neither has met the real service

**Not tried:** a real family's disk. A real phone, too: small screens were only tested in an emulated phone browser.

**Can't do:** Windows programs. Attic recognises them and says so. It never works around copy protection.

## How it works

1. **Look at the disk.** Attic lists the files, finds the DOS programs and guesses the main one.
2. **Save the clean machine.** Every attempt starts again from this checkpoint.
3. **Run it and read the screen.** The old computer is DOSBox in WebAssembly, inside Bun. Its text is read exactly, by comparing each cell with the PC's own font.
4. **Judge.** Code gives one of four verdicts: `dead`, `starts`, `responds` or `remembers`.
5. **Change one thing.** Known fixes come first, then the model if there is one, then a few settings that are labelled as guesses. If the change didn't help, it is rolled back. The limit is 12 attempts or 10 minutes.
6. **Prove it.** Only a word that survived a full restart, twice, earns `remembers`. The model never sees the word.

To try the proof, Attic must know which keys save a record and which find it again. The owner can type them, or the model can suggest them. Without either, Attic stops at `responds` and says that it had no way to check saving.

The family gets their own copy at `responds` or `remembers`, and the repair page says which one it reached.

![The proof page. Two rounds, each with a different random word, on the screen before the restart and again on a new computer after it.](docs/screenshots/readme-proof.png)

## The result so far

We ran Attic on 30 free DOS programs, with **no model**.

| | Ordinary settings | With known fixes |
|---|---|---|
| `remembers` | 5 | 8 |
| `responds` | 14 | 16 |
| `starts` | 3 | 6 |
| `dead` | 8 | 0 |
| **Got as far as it could** | **12 of 30** | **16 of 30** |

"As far as it could" is `remembers` for the 19 programs that can save something, and `responds` for the other 11.

Read these with care:

- **14 of 30 fell short.** 11 of the 19 programs that can save something never reached `remembers`.
- **One fix did all of it.** The 8 programs that improved were all missing the same memory helper, CWSDPMI, and Attic lent them one.
- **The numbers are not blind.** We chose the programs before Attic had run any of them, and the first run had 1 `remembers`. Then we corrected some of the keys for saving, the engine and the known fixes, and ran it again. [corpus/README.md](corpus/README.md) says what changed.
- **The full agent, with a model, is not measured yet:** [result, after the deploy].

Every program and every failure is in [docs/EVALUATION.md](docs/EVALUATION.md). The raw numbers are in [docs/evaluation.json](docs/evaluation.json).

## Try it

You need [Bun](https://bun.sh) 1.4.4 or later.

```bash
bun install --frozen-lockfile
bun ops/seed-shelf.ts                  # repairs our own two test programs for the shelf
ATTIC_LOCAL_OWNER=1 bun src/main.ts    # then open http://localhost:8080
```

The second command does two real repairs. It took under a minute on our machine.

For the free old programs on the shelf too, first run `bun corpus/download.ts mined tde bwbasic eliza foxcalc sudoku86 vitetris`. Without a model, Attic uses its known fixes only. All settings are in [.env.example](.env.example), and [docs/SPRITES.md](docs/SPRITES.md) says how to put it on Fly.io.

`ATTIC_LOCAL_OWNER=1` opens the "Bring a disk" page without sign-in, for this computer only.

![Shop Ledger, our own test program, running in the browser. The page was reloaded, and the name typed before is still in its list.](docs/screenshots/readme-play.png)

## Why it needs Sprites

This is what Attic is designed for. The code is written and tested against a stand-in for the Sprites API. It has not run on a Sprite yet.

| Sprite feature | What Attic does with it |
|---|---|
| Checkpoint and restore | Saves the old computer before the first change, and rolls back to it before each attempt |
| Fork | Turns the repaired machine into the family's own copy |
| Sleep and wake | The family's machine should cost almost nothing until someone opens the link |
| Persistent disk | Records typed today are there next year |
| Isolation and network rules | The owner's unknown old files run on a Sprite that can't reach the internet |
| Connectors | The model, voice and Sprites API keys are never on any Sprite |

The programs on the public shelf are different. We chose them, and they run in the emulator on the Desk, the Sprite with the website, which does have internet.

## Map of the repo

| Folder | What is in it |
|---|---|
| `src/engine` | Starts an old computer, reads its screen, presses its keys |
| `src/intake` | Opens disks, zips and folders, and finds the programs |
| `src/repair` | The loop, the known fixes, the model, the verdict and the proof |
| `src/workshop` | Checkpoint, restore and hand-over, for one computer and for Sprites |
| `src/server`, `src/web` | The website |
| `src/voice`, `src/export` | Speech in and out, and old tables as CSV |
| `corpus` | The list of 30 programs and the evaluation. The programs themselves are not in the repo |
| `tests`, `e2e` | Tests, with small DOS programs that we wrote to fail in known ways |
| `ops` | Fills the shelf, and deploys to Fly.io |
| `video` | The demo video, made with Remotion from recordings of the running app. It has its own `package.json` |

## Documents

| File | What it holds |
|---|---|
| [JUDGES.md](JUDGES.md) | Each claim, where it is in the code, and the command that checks it |
| [PLAN.md](PLAN.md) | What we are building, why, and what "done" means |
| [docs/BACKGROUND.md](docs/BACKGROUND.md) | The event, why this idea, similar tools, decisions made |
| [docs/TASKS.md](docs/TASKS.md) | Every pull request, in order, with its checks |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Parts, data types, the repair loop, security |
| [docs/EVALUATION.md](docs/EVALUATION.md) | The 30 programs, with every failure |
| [docs/ENGINE-NOTES.md](docs/ENGINE-NOTES.md) | What we tested about running DOS inside Bun |
| [docs/SPRITES.md](docs/SPRITES.md) | Fly.io commands and open questions |
| [docs/DESIGN.md](docs/DESIGN.md) | How it should look and sound |
| [docs/SUBMISSION.md](docs/SUBMISSION.md) | Demo, video, post and final checklist |
| [docs/TOOLS.md](docs/TOOLS.md) | Skills and services we use, and why |
| [docs/CLOUD.md](docs/CLOUD.md) | How the build was run in Claude Code on the web |

## Licence

[GPL-2.0](LICENSE), because Attic is built on the GPL-2.0 [`emulators`](https://www.npmjs.com/package/emulators) package from js-dos.

Two things in the repo are not ours and keep their own terms: the memory helper [CWSDPMI](src/engine/cwsdpmi/README.md) and the [Atkinson Hyperlegible](src/web/fonts/atkinson-LICENSE.txt) font. The copied skills in `.claude/skills` have theirs in `.claude/licenses`.
