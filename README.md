# Attic

**Your family's old program still has its disk. Nothing opens it any more. Attic gets it running again, and won't say "fixed" until it has proved it.**

**[Open Attic](https://attic-desk-caw63.sprites.app)** and hide a word in a real old program. No account needed. It sleeps when nobody is there, so the first page can take some seconds.

![The start page: "Moths eat holes. This one mends them." Mothilda, a knitted moth with gold glasses, darns a big ugly Christmas sweater in a warm attic.](docs/screenshots/start.png)

A shop's billing software. A school project. A game somebody's uncle wrote in 1993. Attic is a personal agent for whoever still has that disk:

1. It starts the program on a rebuilt old computer and reads the screen.
2. When the program crashes, Attic goes back to the clean disk, changes **one** thing and tries again.
3. When it runs, **code** types a random word into it, saves, throws that computer away, starts a new one from the disk and looks for the word. Twice.
4. The family gets the program in a browser, at a private link. What they type is still there next year.

An AI model may suggest what to try. It never decides that a program works, and it never sees the word.

On the website she has a face: **Mothilda**, an attic moth who mends holes instead of eating them.

## Hide a word with her

You don't have to believe any of this. Pick a word on the start page. Mothilda types it into a real old program, saves it, and throws the whole computer away. Then she starts a new one, which gets nothing but the disk, and looks for your word. It takes about 15 seconds, and you see every step.

![A visitor hid the word MOTHY in TDE, a free DOS editor. Six steps, each with its time, end with "She found your word". The word is knitted across a picture of the program's screen.](docs/screenshots/word.png)

## Old disks in, mended disks out

**Box is the everyday way in.** A family already keeps its old files somewhere, so nobody has to learn a new website. Drop an old disk in one Box folder. Every night Fly.io wakes Attic for a round, without anybody asking. In a round, it:

1. finds the disks that are new, and copies them. Every download is checked against the fingerprint that Box gave
2. repairs the copy, with the same loop and the same proof
3. puts a folder next to the original: `READ ME FIRST.txt`, `mended disk.zip`, the DOSBox settings, and a CSV of each old table
4. checks that the original still has the same fingerprint

**Say what you remember.** Put a voice note next to the disk: `Shop.zip` and `Shop.m4a`, or a recording inside the disk's folder. Deepgram turns it into text, and the model gets it as a hint. `READ ME FIRST.txt` says what was heard, so the family can correct it, and `Listen first.mp3` reads the result out. If the recording can't be used, the repair goes on and the report says why. A disk with a voice note is always private. This one is tested against stand-ins for Box and Deepgram only.

The folder's name tells the truth: "mended", "runs, saving not proved" or "not mended". Attic has no code to change or delete anything in Box. [How a round works](docs/ARCHITECTURE.md#repair-memory-and-box).

![The Box page, with a finished round.](docs/screenshots/box.png)

*A real round on January 1, 2027: a real Box folder, repaired on Fly.io in 47 seconds.* It is on the [live Box page](https://attic-desk-caw63.sprites.app/box) too.

**Status, January 1, 2027.** Attic runs on Fly.io. These have run there for real: repairs with checkpoints and restores between two Sprites, the word demo, a whole Box round, and Deepgram both ways (a spoken word, a report read out). Pinecone holds the repair memory there, but nothing from a model is in it yet. **Not on the live site yet:** the model, because its account had no credit at the first start, so Doszip and FED only answer the keyboard there. The results below with a model come from one computer, with Claude Opus 5.6 asked through Claude Code. Bringing a disk on the website needs sign-in, which is off, so disks come in through Box. No family's own disk has been through it.

## The result

30 free DOS programs that other people wrote. Every one of them is in [docs/EVALUATION.md](docs/EVALUATION.md), with the ones that fell short.

| | Ordinary settings | With known fixes | With a model too |
|---|---|---|---|
| `remembers` | 6 | 9 | 13 |
| `responds` | 13 | 15 | 12 |
| `starts` | 3 | 6 | 5 |
| `dead` | 8 | 0 | 0 |
| **Got as far as it could** | **13 of 30** | **17 of 30** | **22 of 30** |

"As far as it could" is `remembers` for the 19 programs that can save something, and `responds` for the other 11.

On the website these 30 are one ugly sweater. Each patch is a program, a hole means it didn't start, and a heart means it was proved to save.

![The sweater of 30 patches, mended as far as known fixes and a model got it.](docs/screenshots/sweater.png)

**What the model added.** Nobody wrote down how FED, Doszip, DOS Navigator and NetHack save. The model worked out a way for each, sometimes after failed tries, and code proved it. It also got one game, Bolitaire, to answer the keyboard. When it couldn't, it said so. About GNU Chess: "As far as I know it saves only chess moves and clock times, not words you type, so the usual test of saving a note and finding it again doesn't fit, and saving remains untested."

**What the memory adds.** Working out how a program saves takes a model, and it costs money each time. So once a way is proved, Attic keeps it in Pinecone with the program's first screen. We mended FED a second time with no model at all. Attic found the keys by that screen, tried them, and the proof passed with new random words. *This ran against our stand-in for Pinecone, on one computer, and it was the same program again.*

Read the numbers with care:

- **8 of 30 still fell short.** 6 of the 19 programs that can save something never reached `remembers`.
- **They are not blind.** We chose the programs before Attic had run any of them. But we corrected some save keys, the engine and the known fixes after the first run, and made the model's instructions clearer after watching it on six of these programs. [corpus/README.md](corpus/README.md) says what changed.
- **They move a little.** A model isn't the same twice, and FreeDOS Edit sometimes passes with ordinary settings and sometimes doesn't.
- **All known fixes that helped were one fix.** The 8 programs that didn't start were missing the same memory helper, CWSDPMI.
- The model was Claude Opus 5.6 through Claude Code on a laptop, with 5 minutes or 12 attempts for each program.

## Try it

You need [Bun](https://bun.sh) 1.4.4 or later, and no keys.

```bash
bun install --frozen-lockfile
bun ops/seed-shelf.ts                  # two real repairs, under a minute on our machine
ATTIC_LOCAL_OWNER=1 bun src/main.ts    # then open http://localhost:8080
```

- **Repairs** plays back how a program was brought back, with each rollback. **See the proof** shows the word before and after the restart.
- **Hide a word with her**, on the start page, is the proof with your own word.
- **Try a program** is where anyone uses a repaired program, with no sign-in.
- **Bring a disk** takes files, a folder, a `.zip` or a floppy image. `ATTIC_LOCAL_OWNER=1` opens that page without sign-in, for this computer only.
- For seven free old programs on the shelf too, first run `bun corpus/download.ts mined tde bwbasic eliza foxcalc sudoku86 vitetris`. With a model, add `doszip fed`.

With an API key, or Claude Code on the same computer, a model helps too. See [.env.example](.env.example) and [ops/claude-code-model.ts](ops/claude-code-model.ts).

## Why it needs Sprites

A repair is crash, go back, try again. That is what a Sprite's checkpoints are for.

| Sprite feature | What Attic does with it |
|---|---|
| Checkpoint and restore | Saves the old computer before the first change, and goes back to it before each attempt |
| Fork | Turns the repaired computer into the family's own copy. Built and tested against a stand-in, and off on the live site |
| Sleep and wake | Nobody there, nothing to pay. The next visitor wakes it |
| Persistent disk | Records typed today are there next year |
| Network rules | Unknown old files run on a Sprite that can't reach the internet |
| Service grants | Only the website's Sprite can talk to the one that runs them, save it and take it back. It can't run a command there, and no Sprite holds a token |

| Connector | Job | Without it |
|---|---|---|
| Claude (Anthropic) | Reads the evidence, suggests one change, or how to save a record | Known fixes only |
| Deepgram | The owner says what they remember, on the page or in a voice note next to a disk in Box, and hears the report. A visitor can say the word to hide | Typing and reading |
| Pinecone | Remembers how a program saves, once that is proved. The next program that starts on a similar screen gets those keys first | The model works it out again each time, or nobody does |
| Box | The everyday way in and out: it holds the old disks, its fingerprints prove that a copy is whole, and the mended disks go back next to them | No nightly rounds. The owner brings each disk by hand |

## A real repair, with its mistakes

![Attempt 6 of 6 on FED, as a knitted square with the random word across it. The model tried Ctrl+W, and the word was found again twice.](docs/screenshots/mending.png)

*FED is a free DOS editor that other people wrote. It wouldn't start, and nobody told Attic which keys save in it. Attempt 2 lent it the missing memory helper. In 3 to 5 the model's ideas for saving were wrong. In 6 it tried Ctrl+W, and code proved it. Recorded on January 1, 2027.*

## How it stays honest

- Four results: `dead`, `starts`, `responds` and `remembers`. Code gives them, and only `remembers` counts as fixed.
- The screen is read exactly, by comparing each cell with the PC's own font. No AI vision.
- The model gets no tools. It returns one change from a closed list, or a way to test saving, or it gives up and says why.
- Words on an old screen are evidence, never instructions.
- The limit is 12 attempts or 10 minutes. Every attempt is written down, with the ones that didn't help.
- The originals are kept read-only.

![The proof page. Two rounds, each with a different random word, on the screen before the restart and again on a new computer after it.](docs/screenshots/proof.png)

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

[GPL-2.0](LICENSE), because Attic is built on the GPL-2.0 [`emulators`](https://www.npmjs.com/package/emulators) package from js-dos. The memory helper [CWSDPMI](src/engine/cwsdpmi/README.md) and the fonts [Bagel Fat One](src/web/fonts/bagel-fat-one-OFL.txt), [Atkinson Hyperlegible](src/web/fonts/atkinson-LICENSE.txt) and [Atkinson Hyperlegible Mono](src/web/fonts/atkinson-mono-OFL.txt) are not ours and keep their own terms. Mothilda, her attic, the disk and the box were made for Attic with an image model.
