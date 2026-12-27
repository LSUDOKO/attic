# Background

What we knew when we chose this project, so nobody has to research it again. Checked between December 24 and 27, 2026.

## The event

[Fly.io Hack-mas](https://fly.io/hackmas/), December 26, 2026 to January 1, 2027.

- Build a **personal agent** that runs on a Sprite and uses at least one Sprites connector.
- "Your project must be built during Hack-mas."
- More than one project is allowed, each with its own form (read on the event page on December 27, 2026). Submissions close before midnight PST on Friday, January 1. Winners are announced January 4 to 7.
- Prizes: Grand $2,500, Second $1,500, Ugliest Sweater $1,000, and prizes from partners such as Box, Pinecone, WorkOS and Deepgram. Attic aims for the **Grand Prize**.
- A new partner challenge appears each day. Take one only if removing that service would make Attic worse.
- No judging criteria are published. We found no evidence of AI judging, but the README should still make its case in the first few lines.

## What Fly.io has praised before

From the winners of the November edition and a post by Fly.io's CEO about an October personal-agent event:

1. One sentence that anyone can repeat.
2. The maker's own life, not an invented customer.
3. A Sprite and connectors that the idea truly needs.
4. The model suggests, and code decides.
5. Proof on the screen, open to anyone without sign-in.
6. Limits stated plainly.
7. Voice as a main way in, depth in one subject, and a moment of "your agent can do *that*?"

These are patterns we noticed, not official rules.

## Why Attic

- **The Sprite is essential.** Try, crash, roll back and try again is exactly what checkpoints are for. A fork gives the family its own copy, and sleep makes it nearly free to keep for years.
- **It is personal.** It starts with one real disk and one real person.
- **It can be proved.** A random word survives a restart, or it doesn't.
- **It is deep.** Old CPU speeds, memory types and file limits are a real subject with real failures.

**The weak point:** without a real old program from the owner's life, the story is much weaker. The owner is looking for one.

## Similar tools

| Tool | What it does | How Attic differs |
|---|---|---|
| Cellar | An AI agent sets up Wine for old games on a Mac | Attic gives the family a computer at a link, with nothing to install, and proves that saving works |
| A blog post about Claude | It shows Claude reviving a 2007 game | Attic is a repeatable agent with rollback and proof |
| Online DOS game sites | Play known games in a browser | Attic takes *your* unknown disk and works out the machine |

Say this openly if anyone asks. Don't claim to be the first.

## Decisions already made

| Decision | Reason |
|---|---|
| DOS in WebAssembly inside Bun | Tested and working. Needs no screen. Meant to be the same on a laptop and on a Sprite, but not run on a Sprite yet |
| DOS programs only for now | One subject done well. Windows programs are recognised and refused politely |
| Exact screen reading, not AI vision | A verdict must not depend on a guess |
| A closed list of changes | Every repair can be explained and undone |
| GPL-2.0 | Required by the emulator we build on |
| Code from December 26 only | The event's rule |
