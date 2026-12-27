# Building in Claude Code on the web

**Tasks 2 to 19 are done.** This is how they were run, and how to start another session. What is left needs the owner's computer.

## Start

1. In a terminal, run `claude` and type `/web-setup` once. This connects GitHub, so the cloud can open this private repo.
2. From this folder, run a command like this one, which was written for tasks 2 to 19:

```bash
claude --cloud "Read AGENTS.md, PLAN.md, docs/ARCHITECTURE.md and docs/ENGINE-NOTES.md. Then do every open cloud task in docs/TASKS.md in order, from task 2 to task 19. One pull request per task: tests first, pass the merge check in AGENTS.md, squash-merge, continue. Skip anything that needs a login, a key, a Sprite or the real disk. Stop after task 19, or if a rule in AGENTS.md would be broken, and list what is done, what is not and what you need from me."
```

You can also open https://claude.ai/code, pick this repo and paste the text in quotes.

## GitHub from inside a cloud session

- **Don't start until `/web-setup` says it worked.** Without it, a session may still start but be unable to push its work.
- `gh pr` and `gh issue` are blocked there. Use the built-in GitHub tools or `gh api`: `POST repos/{owner}/{repo}/pulls` opens a pull request, and `PUT repos/{owner}/{repo}/pulls/{number}/merge` with `merge_method=squash` merges it.
- Any branch can be pushed, but not deleted. Leave old branches for the owner.

## Environment settings

- **Network access:** the Limited level's default list includes the npm registry. `corpus/download.ts` gets programs from `gitlab.com`, so add that to **Allowed domains** if it is blocked, or leave the downloads for the owner's computer.
- **Secrets:** none are needed for tasks 2 to 19. Don't add any.

## If packages don't install

Anthropic's docs say Bun has known problems fetching packages through the cloud's proxy. If `bun install --frozen-lockfile` fails, run `npm install --no-package-lock`, continue, and don't commit a `package-lock.json`. Bun still runs the code and tests.

## What stays on the owner's computer

Phases D and E: the Fly.io login, connectors, real Clerk and Sentry projects, the old disk, the video and the submission. To bring a cloud session back to the terminal, use `claude --teleport`.
