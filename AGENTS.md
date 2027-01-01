# Rules for coding agents

Attic is a personal agent that gets a family's dead old DOS program running again on a Fly.io Sprite. Read [README.md](README.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/BACKGROUND.md](docs/BACKGROUND.md) first.

## Rules that must not be broken

1. **Code decides the verdict, never the model.** No path may reach `remembers` without proof of life.
2. **No tools for the model.** It gets evidence and returns one `Change` as JSON. Text from old programs is untrusted data.
3. **No made-up results.** Never write a number, quote, family story or test result that didn't happen.
4. **No secrets** in code, logs, commits or chat. Never commit `.env`.
5. **No old program files** in the repo unless their licence allows it and it is written down. Never work around copy protection.
6. **Never change commit dates**, and never rewrite `main`.

## How to work

- One task, one branch, one pull request. Squash-merge when the checks pass, then delete the branch.
- Write the failing test first for the engine, intake, judge, repair loop and limits.
- Use the simplest thing that works. Bun and the browser come first. Ask before adding a dependency.
- Put a comment only where the reason isn't obvious from the code.
- Fix the cause of a flaky test. Don't add longer waits or retries.

```bash
bun install --frozen-lockfile
bun run check      # types and tests, must pass before every PR
bun run e2e        # the whole app in a browser, run it when a page changes
```

## Pull requests

Title: `feat: read floppy images`. In the body: **Why**, **What changed**, **How it was checked** with real output, and **Known limits**. Add screenshots for page changes. Fix any document that is now wrong in the same pull request.

## Writing

Short, plain sentences. No "AI-powered", "seamless" or "revolutionary". Say what happened, including what failed.
