# Background

Why Attic exists, what is like it, and the choices behind it.

## The idea

Many families have an old program that mattered: a shop's billing software, a school project, a game somebody wrote. The disk survives, but no computer runs it any more. Attic is a personal agent for the person who has that disk.

- **Owner:** one signed-in person who brings the disk.
- **Family:** whoever has the private link, and uses the program again.
- **Visitor:** anyone, with no sign-in, who tries a free old program and watches a repair.

It was built during [Fly.io Hack-mas](https://fly.io/hackmas/), December 26, 2026 to January 1, 2027, because a repair is exactly what a Sprite is good at: try, crash, go back to the checkpoint and try again.

## Similar tools

| Tool | What it does | How Attic differs |
|---|---|---|
| Cellar | An AI agent sets up Wine for old games on a Mac | Attic gives the family a computer at a link, with nothing to install, and proves that saving works |
| A blog post about Claude | It shows Claude reviving a 2007 game | Attic is a repeatable agent with rollback and proof |
| Online DOS game sites | Play known games in a browser | Attic takes *your* unknown disk and works out the machine |

Attic is not the first tool to bring back old software.

## Decisions

| Decision | Reason |
|---|---|
| DOS in WebAssembly inside Bun | It needs no screen, and is meant to be the same on a laptop and on a Sprite |
| DOS programs only | One subject done well. Windows programs are recognised and refused politely |
| Exact screen reading, not AI vision | A verdict must not depend on a guess |
| Code decides, the model suggests | A model that says "it works" proves nothing. A word that survives a restart does |
| A closed list of changes | Every repair can be explained and undone |
| SQLite on the Sprite's disk | One owner and one machine need no more |
| GPL-2.0 | Required by the emulator we build on |

## Risks we accepted

| Risk | Answer |
|---|---|
| Old files may carry viruses | They run only inside the emulator, on a Sprite without internet access |
| Sharing software we may not share | The public shelf holds only free programs and our own. What an owner brings is private |
| Copy protection | Attic never works around it, and says so |
