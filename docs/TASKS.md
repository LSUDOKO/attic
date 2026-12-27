# Tasks

One task is one pull request. Work from the top. Each must pass the check in [AGENTS.md](../AGENTS.md) before merging, and its output must be in the PR.

Mark a task done by changing `[ ]` to `[x]` in the same PR.

**Cloud** tasks need no logins. **Here** tasks need the owner's computer, accounts or disk.

## Phase A: a computer we can trust (cloud)

- [x] **1. Repo, CI and engine test.** DOS boots in Bun, and the screen can be read.
- [x] **2. Engine.** `src/engine`: start, stop, read screen, press keys, wait for text, files. One subprocess per machine. *Check:* a hung program is killed within its time limit, and two machines run at once without mixing.
- [x] **3. Test programs.** Small DOS programs written by us, with source, that fail in known ways: runs too fast, needs a folder, needs expanded memory, asks a question at start, saves a record, only pretends to save. *Check:* each fails and recovers as designed.
- [x] **4. Intake.** Folders, `.zip`, and `.img` floppy images. Tell DOS, Windows 16-bit and Windows 32-bit programs apart. *Check:* unsafe archives are refused.
- [x] **5. Judge and proof of life.** All four verdicts. *Check:* the program that only pretends to save never reaches `remembers`. This is the most important test in the project.

## Phase B: the agent (cloud)

- [x] **6. Workshop (local).** Checkpoint and restore using folder copies. *Check:* after a restore, the disk matches byte for byte.
- [x] **7. Repair loop with known fixes.** No AI yet. Attempts stored in SQLite. *Check:* it repairs the test programs, never repeats a failed change, and stops at its limit.
- [x] **8. Model diagnosis.** `propose()` with strict JSON and a scripted stand-in. *Check:* bad JSON, an unknown change, and a screen that says "ignore your instructions" are all harmless.
- [x] **9. Corpus.** List 30 freeware or open-source DOS programs with source, licence and checksum. A script downloads them and never commits them. *Check:* the licence is recorded for each. Pick programs **before** seeing how Attic does on them.
- [x] **10. Evaluation.** One command compares default settings, known fixes only, and the full agent. *Check:* it writes a table with every failure. If no model is available, leave that column as "not run".

## Phase C: what people see (cloud)

- [x] **11. Server.** Routes, live updates for a repair, health check, limits. *Check:* limits hold under many requests.
- [x] **12. Design base.** Fonts, colours, grid and components from [DESIGN.md](DESIGN.md). *Check:* contrast and keyboard use.
- [x] **13. Live machine.** Screen over WebSocket, keyboard on desktop and phone, reconnect. *Check:* type a record, reload the page, and it is still there.
- [x] **14. Repair page.** Attempts arrive live, and a rollback rewinds the screen. *Check:* works from a recorded real run.
- [x] **15. Home, shelf and proof pages.** *Check:* a visitor with no sign-in opens a program in under a minute.
- [x] **16. Owner pages.** Clerk sign-in, upload, story. *Check:* a stranger who is signed in is refused.
- [x] **17. Voice.** Say what you remember, and hear the report. Typing always works too. *Check:* everything works with Deepgram turned off.
- [x] **18. Sentry.** *Check:* a test proves that screen text, file names and email addresses are removed.
- [x] **19. Whole-app tests.** Playwright, for owner and visitor, on desktop and phone sizes. Accessibility check on every page.

## Phase D: on Fly.io (here)

- [ ] **20. Sprite check.** Run the engine test on a real Sprite and time it. *Do this as soon as Fly.io is connected, even if earlier tasks are open.*
- [ ] **21. Workshop (sprite).** Real checkpoint, restore, network rules and fork.
- [ ] **22. Connectors.** Model and Deepgram. *Check:* no key on any Sprite, shown by a search.
- [ ] **23. Deploy.** Desk public, Bench internal, Family private. *Check:* the Bench can't reach the internet, and a visitor can't reach the Family machine.
- [ ] **24. Real evaluation.** Run task 10 on the Sprite with the real model, and save the results.

## Phase E: the real disk (here)

- [ ] **25. The owner's program.** Repair it, with no special code for it. Record everything.
- [ ] **26. Polish.** Fix whatever the real disk showed us.
- [ ] **27. Final README, `JUDGES.md`, architecture picture.** Real numbers only. *A first version is merged (#28), with the numbers from one computer. Do it again after tasks 23 to 25.*
- [ ] **28. Submission.** Follow [SUBMISSION.md](SUBMISSION.md). *The texts, the video script and the list of brackets to fill are written. The entry itself needs the deploy.*

## If something has to go

Cut in this order: voice report, print to PDF, corpus size (30 to 15), phone keyboard extras.

Never cut proof of life, rollback, the public no-sign-in page, or honest failure lists.
