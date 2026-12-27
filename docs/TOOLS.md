# Skills and services

Chosen for this project only. More would slow the work down.

## Skills in this repo

Claude Code on the web loads skills from a repo's `.claude/skills` folder, but not plugins from a personal computer. So the ones we need are copied here, with licences in `.claude/licenses`.

| Skill | Use it for |
|---|---|
| `poteto-mode` with its principles, `architect`, `tdd`, `no-comments`, `unslop`, `technical-writing` (pstack) | The main way of working |
| `swarm`, `arena`, `interrogate` (pstack) | Only for a hard or disputed choice |
| `diagnosing-bugs` | Any bug or flaky test |
| `typescript-best-practices` | Types |
| `incremental-implementation` | Keeping pull requests small |
| `security-and-hardening` | Tasks 4, 8, 11, 16 and 21 |
| `frontend-design`, `design-taste-frontend` | Tasks 12 to 16. `docs/DESIGN.md` wins if they disagree |
| `accessibility-engineering`, `webapp-testing` | Task 19 |
| `benchmark-checklist` | Tasks 10 and 24 |
| `graphify` | Finding code cheaply once the repo is large |

## Services

| Service | Job | When |
|---|---|---|
| Fly.io Sprites | Runs everything | Phase D |
| Anthropic connector | Diagnosis | Task 22 |
| Deepgram connector | Voice in and out | Task 22 |
| Clerk | Owner sign-in | Code in task 16, real app in phase D |
| Sentry | Error reports | Code in task 18, real project in phase D |
| GitHub Actions, Dependabot | Checks and updates | From the start |
| Context7 or official docs | Current library facts | Always, before using a library |

## Considered and left out

| Tool | Why |
|---|---|
| Vercel, Cloudflare, Netlify | The project must run on a Sprite |
| Supabase, Neon, Prisma | One owner and one machine. SQLite on the Sprite's disk is enough |
| Stripe, blockchain tools | Nothing to sell |
| Box, Pinecone | Add only if a partner challenge gives them a real job |
