# Plan

## The idea

Many families have an old program that mattered: a shop's billing software, a school project, a game someone wrote. The disk survives, but no computer runs it any more.

Attic is a personal agent that brings one back and keeps it alive at a private link.

**One sentence:** "My dad's program hadn't opened in 20 years. My agent got it running again."

(Use that sentence in public only if it is true. Fill in the real person, program and years.)

## The rule that makes it trustworthy

**The model never decides that a program works. Code does.**

Code makes up a random word that the model has not seen, such as `ATTIC-7F3K`. It types that word into the program, saves, shuts the machine down, starts a fresh one from disk and looks for the word on the screen. We call this **proof of life**.

| Verdict | What code observed |
|---|---|
| `dead` | It crashed, froze or returned to the DOS prompt |
| `starts` | Its own screen appeared and stayed |
| `responds` | The screen changed as expected after a key press |
| `remembers` | The random word survived a full restart |

Only `remembers` may be called "fixed". A program with nothing to save, such as many games, can reach `responds` at most, and Attic says so plainly.

## Who uses it

- **Owner:** one signed-in person who brings the disk.
- **Family:** people with the private link, who use the revived program.
- **Visitor:** anyone, with no sign-in, who tries prepared freeware programs and watches a repair.

## Scope

**Must have**

1. Upload files or a floppy image. Attic lists what is inside and spots DOS programs.
2. The owner tells it what they remember, by voice or typing.
3. The repair loop, with rollback after each failure.
4. Proof of life.
5. A live screen in the browser, with keyboard support and saved data.
6. A repair log that shows each attempt: what was seen, what changed, and the result.
7. A public page where visitors use a revived freeware program with no sign-in.
8. A measured result on a set of freeware programs, with the failures listed.

**Good to have**

- A spoken report at the end
- Print to PDF for programs that only knew how to print
- Export of old data files (`.dbf`) to CSV

**Not in this version**

- Windows programs. Attic recognises them and says it can't run them yet. If the owner's real program turns out to be for Windows, reconsider this first
- Breaking copy protection, or sharing software we don't have the right to share
- Accounts for more than one owner

## Why this needs Sprites

| Sprite feature | What Attic does with it |
|---|---|
| Checkpoint and restore | Saves the old computer before each change and rolls back after each failure |
| Fork | Turns the repaired machine into the family's own copy |
| Sleep and wake | The family's machine costs almost nothing until someone opens the link |
| Persistent disk | Records typed today are there next year |
| Isolation and network rules | Unknown old files run on a computer that can't reach the internet |
| Connectors | Model and voice keys are never on any Sprite |

## Known risks

| Risk | Answer |
|---|---|
| The owner's program isn't available yet | Build and test with freeware first. Attic must accept a new disk without code changes |
| Running on a Sprite is untested | The engine is plain WebAssembly inside Bun and needs no screen. Test it first once Fly.io is connected |
| Similar tools exist, such as Cellar (an AI agent that sets up Wine for games on a Mac) | We give the family a machine at a link, with nothing to install, and prove that it saves data |
| A repair may be slow in a live demo | Show a recorded real run next to the live one, and label it |
| Old files may carry viruses | They run only inside the emulator, on a machine without internet access |

## How we work

- One pull request for each task in [docs/TASKS.md](docs/TASKS.md). Merge only when the check in [AGENTS.md](AGENTS.md) passes.
- Real numbers only. If something was not measured, say so.
- Everything here is built between December 26 and January 1. Never change commit dates.
- Aim to submit by **December 31**. The page says submissions close "before midnight PST" on Friday, January 1.
