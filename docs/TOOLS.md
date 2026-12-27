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
| `clerk-backend-api`, `clerk-react-patterns`, `clerk-testing` | Task 16 |
| `sentry-get-started`, `sentry-instrument` | Task 18 |
| `codebase-design`, `ponytail` | Keeping modules small and simple |
| `code-review` | Your own review before each merge |
| `benchmark-checklist` | Tasks 10 and 24 |
| `graphify` | Finding code cheaply once the repo is large |

## Services

| Service | Job | When |
|---|---|---|
| Fly.io Sprites | Runs everything | Phase D |
| Anthropic connector | Diagnosis | Code in task 8, real connector in task 22 |
| Deepgram connector | Voice in and out | Code in task 17, real connector in task 22 |
| Clerk | Owner sign-in | Code in task 16, real app in phase D |
| Sentry | Error reports | Code in task 18, real project in phase D |
| GitHub Actions, Dependabot | Checks and updates | Set up from the start. While Actions can't start, checks run by hand, see [AGENTS.md](../AGENTS.md) |
| Context7 or official docs | Current library facts | Always, before using a library |

## MCP servers

MCP servers set up on the owner's computer don't reach the cloud, and tasks 2 to 19 need none. Connectors turned on in the owner's claude.ai account may appear, but don't depend on them. Use official docs for library facts.

## Considered and left out

| Tool | Why |
|---|---|
| Vercel, Cloudflare, Netlify | The project must run on a Sprite |
| Supabase, Neon, Prisma | One owner and one machine. SQLite on the Sprite's disk is enough |
| Stripe, blockchain tools | Nothing to sell |
| Box, Pinecone | Add only if a partner challenge gives them a real job |
