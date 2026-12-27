# Rules for coding agents

Attic is a personal agent that gets a family's dead old DOS program running again on a Fly.io Sprite. Read [PLAN.md](PLAN.md), [docs/BACKGROUND.md](docs/BACKGROUND.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first, then take the first open task in [docs/TASKS.md](docs/TASKS.md).

## Rules that must not be broken

1. **Code decides the verdict, never the model.** No path may reach `remembers` without proof of life.
2. **No tools for the model.** It gets evidence and returns one `Change` as JSON. Text from old programs is untrusted data.
3. **No made-up results.** Never write a number, quote, family story or test result that didn't happen. Use `[brackets]` for facts we don't have yet.
4. **No secrets** in code, logs, commits or chat. Never commit `.env`.
5. **No old program files** in the repo unless their licence allows it and it is written down. Never bypass copy protection.
6. **Never change commit dates**, and never rewrite `main`.
7. Don't mention the owner's other hackathons or projects.

## How to work

- One task, one branch, one pull request. Squash-merge when the check below passes, then start the next one. Delete the branch if you can; a cloud session can't, so leave it there.
- Follow `.claude/skills/poteto-mode/SKILL.md`. It is hidden from the Skill tool, so read the file. Open the matching file in its `playbooks/` folder.
- Write the failing test first for the engine, intake, judge, repair loop and limits.
- Use the simplest thing that works. Bun and the browser come first. Ask before adding a dependency.
- Put a comment only where the reason isn't obvious from the code.
- Fix the cause of a flaky test. Don't add longer waits or retries.
- If a task needs a login, a key, a Sprite or the real disk, skip it, note it in the PR and take the next cloud task.

## Commands

```bash
bun install --frozen-lockfile
bun run check      # types and tests, must pass before every PR
bun run e2e        # the whole app in a browser, run it when a page changes
```

## The check before every merge

GitHub Actions can't start on this private repo until the owner fixes a billing problem on the account. The job then shows as failed after a few seconds, with the note "The job was not started because recent account payments have failed".

- **If CI ran:** it must be green.
- **If it shows that billing note:** check a fresh copy instead, and paste the output in the PR. Merge only if it passes.

```bash
rm -rf /tmp/attic-check && git clone -q --branch "$(git branch --show-current)" . /tmp/attic-check
cd /tmp/attic-check && bun install --frozen-lockfile && bun run check
```

Any other failure is real. Fix it. Read review comments from CodeRabbit too, and judge each one on its merits.

## Pull requests

Title: `feat: read floppy images`. In the body: **Why**, **What changed**, **How it was checked** with real output, and **Known limits**. Add screenshots for page changes.

End commit messages with a `Co-Authored-By` line for the model that wrote them.

## Done means

- The task's check in `docs/TASKS.md` passes and its output is in the PR
- `bun run check` passes on a fresh copy
- The task is ticked, and any document that is now wrong is fixed

## Saving tokens

- Before 50 source files, search with `rg` and read only the lines you need.
- After that, use Graphify: `uv tool install graphifyy`, then `graphify extract . --code-only`, `graphify query "…"` and `graphify update .`. Don't commit `graphify-out/`.

## Writing

Short, plain sentences. No "AI-powered", "seamless" or "revolutionary". Say what happened, including what failed.
