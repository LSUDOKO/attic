# Submission

Everything to paste, film and check. Text in `[brackets]` is not known yet. Never fill one with a guess. The last section lists them all.

## What the event asks for

Read on December 27, 2026 on [the event page](https://fly.io/hackmas/) and [its form](https://docs.google.com/forms/d/e/1FAIpQLSfyfa0GMCBakU0rt54H54aFKYaVroS7R0yL96fNtbItREuRxg/viewform).

- An agent that runs on a Sprite and uses at least one Sprites connector. **Attic can't be entered before the deploy.**
- Built during Hack-mas, December 26 to January 1
- A link to the code, a demo, and a sentence or two about the agent
- A public post on X, Bluesky, LinkedIn or Reddit, with a short demo, that tags @flydotio
- The form closes at 11:59 PM Pacific on Friday, January 1. We aim for December 31
- More than one project is allowed, each with its own form

Hack-mas has not published judging criteria. A video is welcome but does not affect the score.

| The form asks | Our answer |
|---|---|
| Your name, email address, and the email of the Fly.io account if it is another one | The owner fills this in |
| What is your agent called? | Attic |
| What does your agent do? A sentence or two | "For the form", below |
| Which Sprites connector (or connectors) did you use? | [connectors that really answered: the Sprites API, the model, Deepgram] |
| Link to your code (public GitHub repo) | [repo link, once the owner has made it public] |
| Link to your demo (public) | [public link] |
| Link to your post | [post link] |
| Anything else the judges should know? (optional) | "Full description", below |

## Text to paste

### One line

> A personal agent that gets a family's dead old DOS program running again, and never calls it fixed without proof.

### For the form, two sentences

> Attic takes the files from an old disk, runs the DOS program on a rebuilt old computer, and after a failure it rolls back, changes one thing and tries again. It calls the program fixed only when code has saved a random word in it, started a new computer from the disk and read the word back, twice.

### Short description

> Attic is a personal agent for families with an old DOS program that no computer opens any more. It runs the program, reads the screen, and when something fails it rolls back and changes one thing. Code decides the result, never a model: a random word must survive a full restart, twice. The family gets the program in a browser, at a private link.

### Full description

> [Story: whose program it was, what it did, which years. Leave this line out if there is no real story.]
>
> Many families have an old program that mattered: a shop's billing software, a school project, a game somebody wrote. The disk survived, but no computer opens it. Attic is a personal agent for the person who has that disk.
>
> The owner brings the files and says what they remember. Attic finds the DOS programs, starts one in an emulator and reads the screen. If it fails, Attic goes back to the clean disk and changes one thing. Known fixes come first, then a model if one is set up, then guesses that are labelled as guesses. A change that didn't help is rolled back.
>
> A model never decides that a program works. Code types a random word into the program, saves it, throws the computer away, starts a new one from the disk and looks for the word. It does this twice. Only then does Attic say "remembers".
>
> Real today: the repair loop, the proof, the log of every attempt, and the repaired programs running in a browser. [STATUS]
>
> We measured it on 30 free DOS programs, with known fixes and no model. Programs that remember went from 5 to 8. Programs that didn't start went from 8 to 0. 16 of 30 got as far as they could, up from 12. The weak points: 14 fell short, one fix, a missing memory helper, did all of the improving, and the test wasn't blind, because we corrected Attic and some of the save keys after the first run. [RESULT WITH A MODEL]
>
> It is designed for Sprites. A checkpoint holds the clean computer, and a restore is the rollback. A fork becomes the family's own copy, which can sleep until someone opens the link. The owner's unknown files run on a Sprite with no internet access. Connectors keep the keys off every Sprite.
>
> Next: disks from real families, and finding the save keys for more programs. Windows programs are not supported.

What it says about Sprites (checkpoints save the disk, forks, sleep, connectors) matches [Fly.io's overview](https://docs.fly.io/sprites) and the event page. We have not seen it for ourselves yet.

Two brackets change with the deploy:

| Bracket | Until then | Afterwards |
|---|---|---|
| `[STATUS]` | "All of this ran on one computer. It has not run on Fly.io, with a real model or on a real family's disk yet. Sign-in and voice were tested only against stand-ins." | Only what was seen: "It runs on Fly.io at [public link]." Then name each part that still has not met the real service |
| `[RESULT WITH A MODEL]` | "The full agent, with a model, is not measured yet." | The third column of [EVALUATION.md](EVALUATION.md) after task 24, even if it is no better. If the other columns change too, change the numbers everywhere |

## Posts

Each post must tag @flydotio. The entry needs a public post with a short demo, so publish the final one after the deploy.

**Short, true today:**

> I'm building Attic, an agent that gets dead old DOS programs running again. It fails, rolls back, changes one thing and retries. It says "remembers" only after code saves a random word, restarts the old computer and reads it back. Not on Sprites yet. @flydotio

**Long, true today:**

> The disk survived, but no computer opens the program any more. I'm building Attic for that, during Hack-mas by @flydotio.
>
> It runs an old DOS program, reads the screen, and when it fails it rolls back and changes one thing. No model may say that it works. Code saves a random word, starts a new computer from the disk and looks for the word, twice.
>
> On 30 free programs, with no model yet, the ones that remember went from 5 to 8. 14 of the 30 still fell short, and one fix did all of the improving.
>
> It runs on one computer today. Next stop: Fly.io Sprites.

**After the deploy**, replace "Not on Sprites yet." with "Try it: [public link]", and the long post's last paragraph with "Try it, no sign-in: [public link]". Add the video. If there is a real story, start with it:

> [My dad]'s [1994 billing program] hadn't opened in [20] years. My agent got it running again.

## Video, about 2 minutes

Before filming:

- Start Attic with a filled shelf (see "Try it" in the [README](../README.md#try-it)). Or use the public link `[after deploy]`.
- Turn off "reduce motion" on the computer, or the rollback isn't animated.
- Use a new private window, so the ledger's list starts empty.
- The repair is **Shop Ledger for slow computers**. It is the only one on the shelf with a rollback. It is our own test program, and we say so.

| Time | On screen | Words |
|---|---|---|
| 0:00 | Start page, `/`. Don't click yet | "The disk survived, but no computer opens the program any more. Attic is a personal agent that gets it running again, and never calls it fixed without proof." |
| 0:12 | Menu: **Repairs** (`/repairs`). Click the title **Shop Ledger for slow computers** | "This is our own small test program. We gave it a real old fault on purpose. This is a recording of its repair, played faster than it ran." |
| 0:23 | Click **Watch the repair**. Attempt 1 ends in "Runtime error 200". Attempt 2 does too, and the screen rewinds: "Rolling back to the clean machine". Attempt 3 starts. It plays in about 8 seconds, so stay on the list of attempts afterwards | "It crashes, because the computer is too fast. Attic slows it down. It crashes again, so that change is rolled back. Slower still, and it starts." |
| 0:42 | Click **See the proof** (`/proof/…`). Show round 1 before and after the restart, then scroll to round 2 | "Starting isn't enough. Code types a random word, saves it, throws that computer away and starts a new one from the disk. The word is there. It does this twice. A model never decides, and never sees the word." |
| 1:02 | Click **See the whole repair**, then **Use it** (`/play/shop-ledger-too-fast`). Press `1`, type `TEST CUSTOMER`, press Enter. Wait for "Your work is saved." under the screen | "Now I use it myself, in the browser. I add a customer, and it is saved." |
| 1:14 | Press any key for the menu, then `Q`. Wait for "The program has ended". Reload the page and press `2` | "I leave the program, so that computer is gone. I reload the page. This is a new one, and the customer is still there." |
| 1:28 | Menu: **Results** (`/results`). Show the first table, "How it was measured", then **Where it fell short** | "We measured thirty free programs, with no model. Eight remember, up from five. But fourteen fell short, one fix did all of the improving, and the test wasn't blind. Every failure is here." |
| 1:46 | `[after deploy]` **Bring a disk** (`/owner`) at the public link, then a live repair with its rollback. See below | "On Fly.io, the rollback is a Sprite going back to its checkpoint." |
| 1:54 | `[after deploy]` The start page with the public link. Before the deploy: the start page and "Not on Fly.io yet" | "Try it yourself, with no sign-in." Before the deploy: "Next, it moves to Fly.io Sprites." |

**Two traps**

- A reload within 15 seconds joins the *same* running computer. That is why the script presses `Q` first. Without it, don't say "a new one".
- The shelf is repaired with folder copies, even on Fly.io. So the recording at 0:23 never shows a Sprite checkpoint. Only a repair started from **Bring a disk** does.

**The shot at 1:46.** Choose `tests/programs/TOOFAST.COM`, call it "Test ledger", and open **I know which keys save a record**. Say the line only if the rollback was really seen. If the wait is cut, say so on screen.

- The owner's page needs Clerk set up on the public site. Don't film the sign-in or an email address.
- This repair also makes a Family Sprite. With the Desk and the Bench that is three, which may be all that the Free plan allows. Delete it after filming, before the real disk is repaired.

| To save a new record | To find it again |
|---|---|
| `wait Choose:`<br>`type 1`<br>`wait Customer name:`<br>`type WORD`<br>`press enter`<br>`wait Record saved` | `wait Choose:`<br>`type 2`<br>`wait Records on file:` |

**With the real disk** `[after task 25]`, these shots replace the opening, and the real repair replaces our test program:

1. The real disk in a hand. Whose it was: [who, which program, which years]
2. It fails to open on a modern computer
3. The old program's first screen. Hold it for two seconds
4. The person who used it sees it again, if they are happy to be filmed

Use real footage. If a run is sped up, cut or recorded earlier, say so on screen. Never show the family link: whoever has it can open that computer.

Video link: [video link]

## `JUDGES.md`

[JUDGES.md](../JUDGES.md) is one table: claim, file, command to check it, starting with "It never calls a program fixed without proof". After the deploy, move what was seen on Fly.io out of its "stand-in" table, and fill the `[brackets]` in the README.

## Before submitting

- [ ] Attic runs on a Sprite and has used at least one connector
- [ ] The public link works in a private window and on a phone
- [ ] Every number appears in a saved results file
- [ ] Every known limit is listed, worst first
- [ ] No private data, real names or old program files in the repo or its history
- [ ] We have the right to show the program in the video
- [ ] `.claude/skills` is removed, or each licence is kept
- [ ] The repo is made public, by the owner
- [ ] The post tags @flydotio, is public, and has the demo
- [ ] No `[bracket]` is left in anything that was pasted
- [ ] Sprites stay online until at least January 7

## What to fill in after the deploy

Line numbers are from December 27, 2026 and move when a file is edited. Find the brackets again with:

```bash
rg -n "\[[^\]]*(after|CHECK|deploy|who|link|STATUS|RESULT|Story|dad|program|connectors|20)[^\]]*\]" README.md JUDGES.md PLAN.md docs
```

It also finds ordinary links. JUDGES.md has no brackets, only sentences to change.

**Brackets**

- [ ] `README.md:13` the public link
- [ ] `README.md:14` whose disk it was, or remove the line
- [ ] `README.md:74` the result with a model
- [ ] `docs/ARCHITECTURE.md:31` is three Sprites really the Free plan's limit?
- [ ] `docs/ARCHITECTURE.md:157` does the custom connector for the Sprites API work?
- [ ] `docs/ARCHITECTURE.md:3` explains `[CHECK]`. Remove it when none is left
- [ ] `docs/SUBMISSION.md:23` connectors used
- [ ] `docs/SUBMISSION.md:24` repo link
- [ ] `docs/SUBMISSION.md:25` public link, for the form
- [ ] `docs/SUBMISSION.md:26` post link
- [ ] `docs/SUBMISSION.md:45` the family's story, or remove the line
- [ ] `docs/SUBMISSION.md:53` status
- [ ] `docs/SUBMISSION.md:55` result with a model
- [ ] `docs/SUBMISSION.md:67` public link inside the status text
- [ ] `docs/SUBMISSION.md:88` public link in both posts
- [ ] `docs/SUBMISSION.md:90` who, which program, how many years
- [ ] `docs/SUBMISSION.md:96`, `110` and `111` shots marked `[after deploy]`
- [ ] `docs/SUBMISSION.md:127` and `129` shots with the real disk
- [ ] `docs/SUBMISSION.md:136` video link

**Sentences without brackets that the deploy makes wrong**

Change each one only for the part that was really seen.

- [ ] `README.md:30` to `34` the list of what met only stand-ins
- [ ] `README.md:36` a real disk and a real phone
- [ ] `README.md:98` "It has not run on a Sprite yet"
- [ ] `JUDGES.md:31` to `43` the stand-in table
- [ ] `JUDGES.md:58` and `63` known limits 1 and 6
- [ ] `docs/ARCHITECTURE.md:21` and `161` not run on Fly.io yet
- [ ] `docs/BACKGROUND.md:53` not run on a Sprite yet
- [ ] `docs/SPRITES.md:3`, `34` and the open questions from `74`
- [ ] `docs/SUBMISSION.md:9` "can't be entered before the deploy", and `61` "not seen it for ourselves"
- [ ] `docs/SUBMISSION.md:84` and `109` "no model" and the numbers. After task 24 the results page shows what the full agent reached, so check them against the screen
- [ ] `README.md:57` "no model"
- [ ] `PLAN.md:75` "untested", and `74` once there is a real disk
- [ ] `docs/BACKGROUND.md:37` the same
- [ ] `docs/TASKS.md:39` to `50` tick what is done
