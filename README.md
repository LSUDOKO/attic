# Attic

**A personal agent that gets your family's dead old program running again, and keeps the computer it runs on.**

Give Attic the files from an old disk and tell it what you remember. It works out which computer the program expected, builds one, runs the program and reads the screen. When it crashes, Attic rolls the machine back, changes one thing and tries again. It never calls a program fixed until it has saved a record, restarted the machine and read that record back.

Built for [Fly.io Hack-mas](https://fly.io/hackmas/), December 26, 2026 to January 1, 2027.

> **Status:** the whole app runs on one computer. It hasn't run on Fly.io, with a real model or on a real family's disk yet. What is done is ticked in [docs/TASKS.md](docs/TASKS.md). This page is rewritten in the last step with real results only.

## Try it

You need [Bun](https://bun.sh) 1.4.4 or later.

```bash
bun install --frozen-lockfile
bun ops/seed-shelf.ts                  # repairs our own two test programs for the shelf
ATTIC_LOCAL_OWNER=1 bun src/main.ts    # then open http://localhost:8080
```

For the free old programs on the shelf too, first run `bun corpus/download.ts mined tde bwbasic eliza foxcalc sudoku86 vitetris`. Without a model, Attic uses its known fixes only. All settings are in [.env.example](.env.example), and [docs/SPRITES.md](docs/SPRITES.md) says how to put it on Fly.io.

## Documents

| File | What it holds |
|---|---|
| [PLAN.md](PLAN.md) | What we are building, why, and what "done" means |
| [docs/BACKGROUND.md](docs/BACKGROUND.md) | The event, why this idea, similar tools, decisions made |
| [docs/TASKS.md](docs/TASKS.md) | Every pull request, in order, with its checks |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Parts, data types, the repair loop, security |
| [docs/ENGINE-NOTES.md](docs/ENGINE-NOTES.md) | What we tested about running DOS inside Bun |
| [docs/SPRITES.md](docs/SPRITES.md) | Fly.io commands and open questions |
| [docs/DESIGN.md](docs/DESIGN.md) | How it should look and sound |
| [docs/SUBMISSION.md](docs/SUBMISSION.md) | Demo, video, post and final checklist |
| [docs/TOOLS.md](docs/TOOLS.md) | Skills and services we use, and why |
| [docs/CLOUD.md](docs/CLOUD.md) | How to run the build in Claude Code on the web |

## Licence

GPL-2.0, because Attic is built on the GPL-2.0 [`emulators`](https://www.npmjs.com/package/emulators) package from js-dos.
