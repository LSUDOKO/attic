<p align="center"><a href="https://attic-desk-caw63.sprites.app"><img src="docs/screenshots/banner.gif" width="100%" alt="Attic. Moths eat holes. This one mends them. Mothilda, a knitted moth with gold glasses, flies over a red Nordic band and leaves a golden running stitch."></a></p>

<h3 align="center">A personal AI agent that gets your family's old DOS program running again,<br>and won't say "fixed" until it has proved that it still saves.</h3>

<p align="center">
  <a href="https://attic-desk-caw63.sprites.app"><b>Open Attic</b></a> &nbsp;|&nbsp;
  <a href="https://youtu.be/Ajlb8318vMg"><b>Watch the film</b></a> &nbsp;|&nbsp;
  <a href="https://attic-desk-caw63.sprites.app/box">Real Box rounds</a> &nbsp;|&nbsp;
  <a href="https://attic-desk-caw63.sprites.app/repairs">Every repair</a> &nbsp;|&nbsp;
  <a href="https://attic-desk-caw63.sprites.app/results">30 programs, measured</a> &nbsp;|&nbsp;
  <a href="JUDGES.md">Check each claim</a>
</p>

A shop's billing software. A school project. A game somebody's uncle wrote in 1993. The disk survived, and nothing opens it any more.

Others can copy the **files** off an old floppy disk. Attic brings back the **program**: the same screens, the same keys, and the family's records still in it. It runs on [Fly.io Sprites](https://sprites.dev), and **Box** is its front door: drop an old disk in a folder, and find a mended one next to it.

On the website she has a face. **Mothilda** is an attic moth who mends holes instead of eating them.

**In short**

- **Nobody has to start it.** At 11:46 PM Pacific time on January 1, 2027, Fly.io woke Attic on a schedule. It found two new disks in Box, repaired them, proved that both save, and put the results next to them, in 2 minutes 10 seconds.
- **Six of six** disks that went through Box came back proved, and every original stayed unchanged.
- **Try it in 20 seconds, with no account:** give her [your own word](https://attic-desk-caw63.sprites.app), and she finds it again on a new computer.
- **Measured on 30 old programs.** 13 got as far as they could with ordinary settings, 17 with known fixes, and 22 with a model on our own computer. The [8 that fell short](#the-result-thirty-old-programs-one-ugly-sweater) are listed too.
- **Code decides, not AI.** "Fixed" means that a random word came back on a new computer, twice, with two different words.
- **Two Sprites.** Old files run on one that can't reach the internet, and no key is on either.

## What Hack-mas asks for, and the proof

[Fly.io Hack-mas](https://fly.io/hackmas/) publishes rules and no scoring sheet, so this follows its rules.

| The rule | What Attic does | Proof |
|---|---|---|
| **A personal agent** | Made for one family and its old disks. It finds a new one, tries a change, looks at the screen, goes back if that didn't help, and stops when saving is proved or a limit is reached | [A repair, try by try](https://attic-desk-caw63.sprites.app/repair/4686115c-5512-44ce-b6da-ac41916e6fd4) |
| **Runs on Fly.io Sprites** | Two Sprites. Checkpoints and restores are how it repairs, and a schedule wakes it every night | [Live site](https://attic-desk-caw63.sprites.app), [why it needs them](#why-it-needs-sprites) |
| **At least one Sprites connector** | Three do real work: **Box**, **Deepgram** and **Pinecone**. Claude is connected too, but without credit | [What each one does](#why-it-needs-sprites) |
| **Built during Hack-mas** | The first commit is from December 27, 2026 | [Commits](https://github.com/LSUDOKO/attic/commits/main) |
| **Code, and a demo** | Open source, GPL-2.0. The demo needs no account | [Demo](https://attic-desk-caw63.sprites.app), [film](https://youtu.be/Ajlb8318vMg) |
| **Shared, with @flydotio** | Posted on X with the film | [The post](https://x.com/_arpit1/status/2139244473397965038) |

## The film, 3 minutes 20 seconds

<p align="center"><a href="https://youtu.be/Ajlb8318vMg"><img src="docs/screenshots/film.jpg" width="820" alt="Watch the Attic film on YouTube. Mothilda, the knitted moth, holds a needle beside an old beige computer. The words say: From 1993. Works again."></a></p>

*The website and the old program screens are real recordings, with some waits shortened. The voice is a computer's, and the props were made with AI.*

The film is also [on X](https://x.com/_arpit1/status/2139244473397965038).

## See it work, with your own word

You don't have to believe any of this. Open [the start page](https://attic-desk-caw63.sprites.app) and pick a word. No account needed.

<p align="center"><img src="docs/screenshots/word.gif" width="900" alt="A visitor types MOTHY. An old BASIC program saves it, the whole computer is thrown off the screen, a new one starts with only the disk, and MOTHY appears knitted across its screen with six timed steps."></p>

*Recorded on the live site on January 1, 2027, and played 1.5 times as fast.* Mothilda types the word into a real old program, saves it with that program's own keys, and throws the whole computer away. Then a new computer gets nothing but the disk, and she looks for the word. It took 15 seconds.

## What ran for real

Everything here happened on Fly.io on January 1, 2027, Pacific time, not on a laptop.

| What | Measured | See it |
|---|---|---|
| A visitor's word survives a new computer | found after **15.0 s** | [do it yourself](https://attic-desk-caw63.sprites.app) |
| Old disks dropped in Box, mended disks back next to them | **6 of 6 proved**, in four rounds, 24 files written back, every original unchanged | [the rounds](https://attic-desk-caw63.sprites.app/box) |
| A Box round that a schedule started, with nobody there | **2 disks in 2 min 10 s**, both proved | [the rounds](https://attic-desk-caw63.sprites.app/box) |
| Save the computer with a Sprite checkpoint | **0.35 s** | [docs/SPRITES.md](docs/SPRITES.md#answered-by-our-own-sprites-january-1-2027) |
| Go back to it with a restore | **2.8 s** | the same page |
| FED repaired from Pinecone memory, with no AI model | **48 s**, 3 attempts, proved twice | [the repair](https://attic-desk-caw63.sprites.app/repair/1ff4efb7-02ff-42ec-915c-67ccc1759511) |
| Doszip Commander, the same way | **37 s**, 2 attempts, proved twice | [the repair](https://attic-desk-caw63.sprites.app/repair/55f67a1a-e5ae-4741-9312-d1dcd5909fe4) |
| Deepgram hears a spoken word | **0.15 s**, "Anita" came back as `ANITA` | "Say your word" on the start page |
| Deepgram reads a repair report out | a 125 KB MP3 | [listen](https://attic-desk-caw63.sprites.app/api/repairs/b3c98bf9-8078-43eb-9d85-c2b2186ad9f1/report) |
| The Sprite that runs old files can't reach the internet | refused | checked by [ops/deploy.ts](ops/deploy.ts) each time |
| The website can't run commands on that Sprite | refused with 403 | [docs/SPRITES.md](docs/SPRITES.md) |
| First deploy, the first 11 repairs, an update and the first Box round | about **2.3 cents** | Fly.io's own usage numbers |

**Not yet on the live site:** the AI model. It is connected, but the account behind it has no credit that the connector can use. So a program that Attic has never seen gets known fixes and the memory there, and no new ideas. Results with a model come from one computer, and say so. Bringing a disk on the website needs sign-in, which is off, so disks come in through Box. No family's own disk has been through Attic yet.

## Old disks in, mended disks out

A family already keeps its old files somewhere, so nobody has to learn a new website. **Box is the everyday way in, and the way out.** On the live site it is the only way in for a new disk, so without Box no new disk could reach it. Every night Fly.io wakes Attic for a round, without anybody asking:

1. **Find.** It looks in one Box folder for disks that are new, and copies them. Every download is checked against the fingerprint that Box gave.
2. **Mend.** It repairs the copy, with the same loop and the same proof as everywhere else.
3. **Bring back.** A folder appears next to the original:
   - `READ ME FIRST.txt`: what was wrong, what was changed, and the proof
   - `mended disk.zip`: the disk, with the changes that helped
   - `attic.conf`: the settings, for DOSBox on your own computer
   - one `.csv` for each old table, ready for a spreadsheet
4. **Check again.** The original must still have the same fingerprint. Attic has no code to change or delete anything in Box.

![The live Box page, in Pacific time. On January 1, 2027 at 11:46 PM a round took 2 minutes: Bywater BASIC and setedit both say "Remembers", four files went back to Box for each, and the originals have the same fingerprint as before. At 6:00 PM the nightly round found nothing new in the folder.](docs/screenshots/box.png)

**Six disks went through Box for real on January 1, 2027, Pacific time.** They are free programs, not a family's own.

| Disk in Box | What was wrong | What got it to save | Result |
|---|---|---|---|
| [FED](https://attic-desk-caw63.sprites.app/repair/2ea6a3e9-c84b-40cf-9d66-31ac8f6ded4c) | It didn't start | A known fix, then the keys from Pinecone | `remembers`, 3 attempts |
| [Doszip Commander](https://attic-desk-caw63.sprites.app/repair/e5c34e9b-1594-4f9d-ac65-ac6c137d21ca) | It ran, but nobody knew how it saves | The keys from Pinecone | `remembers`, 2 attempts |
| [Pico](https://attic-desk-caw63.sprites.app/repair/00058f21-3863-4b88-aaa0-ad21e5a8dc13) | It didn't start | A known fix | `remembers`, 2 attempts |
| [MinEd](https://attic-desk-caw63.sprites.app/repair/b3c98bf9-8078-43eb-9d85-c2b2186ad9f1) | It didn't start | A known fix | `remembers`, 2 attempts |
| [setedit](https://attic-desk-caw63.sprites.app/repair/4686115c-5512-44ce-b6da-ac41916e6fd4) | It didn't start | A known fix | `remembers`, 2 attempts |
| [Bywater BASIC](https://attic-desk-caw63.sprites.app/repair/8e597ab7-9960-43b5-a87d-2c220dde54d9) | Nothing. It still had to be proved | Nothing | `remembers`, 1 attempt |

No model was used in these rounds. The keys in Pinecone came from a model on our computer, and we put them there by hand. For the other four, our list of free programs already holds the keys that save. We started the first three rounds ourselves. For the last one, with setedit and Bywater BASIC, we put the disks in Box and set a schedule for a few minutes later, and Fly.io woke Attic and started it. The nightly schedule runs the same command. It first went off by itself at 6 PM Pacific time on January 1, found nothing new, and ended. A round before all of these failed after 3 seconds, because Fly.io refused the way we made checkpoints. We changed that, and the failed round is still on the page.

The folder's name tells the truth: "mended", "runs, saving not proved" or "not mended".

**Tell her what you remember.** Put a voice note next to the disk, `Shop.zip` and `Shop.m4a`: "Dad always pressed F10 to save." Deepgram turns it into text, and the model gets it as a hint. The report says what was heard, so the family can correct it, and `Listen first.mp3` reads the result out. A disk with a voice note is always private. *This part is tested against stand-ins for Box and Deepgram only.*

[How a round works](docs/ARCHITECTURE.md#repair-memory-and-box)

## How a repair works

```mermaid
flowchart LR
  A["Old disk"] --> B["Checkpoint"]
  B --> C["Start the old computer<br>and read its screen"]
  C --> D{"Does it run?"}
  D -->|"no"| E["Restore, change ONE thing"]
  E --> C
  D -->|"yes"| F["Type a random word, save,<br>throw the computer away"]
  F --> G["New computer,<br>only the disk"]
  G --> H{"Is the word there?<br>Twice?"}
  H -->|"no"| E
  H -->|"yes"| I["Remembers"]
  classDef wool fill:#fff0e0,stroke:#c8193c,color:#2a1020
  classDef berry fill:#c8193c,stroke:#7a0b27,color:#ffffff
  classDef gold fill:#f9bd3f,stroke:#b57a10,color:#2a1020
  class A,C,F,G wool
  class B,E gold
  class D,H,I berry
```

- **One change at a time.** A change that doesn't help is rolled back, so the disk never collects guesses.
- **Code decides, not AI.** The model may suggest what to try. It never says that a program works, and it never sees the word.
- **Four results:** `dead`, `starts`, `responds` and `remembers`. Only `remembers` counts as fixed.

Here is a real one, with its mistakes:

<p align="center"><img src="docs/screenshots/mending.gif" width="900" alt="Six attempts on FED. The knitted square grows when an attempt helps and is pulled out when it doesn't. In the sixth the model tries Ctrl+W, and the random word is found twice."></p>

*FED is a free DOS editor that other people wrote. It wouldn't start, and nobody told Attic which keys save in it. Attempt 2 lent it a missing memory helper. In 3 to 5 the model's ideas for saving were wrong. In 6 it tried Ctrl+W, and code proved it. Recorded on one computer, with Claude Opus 5.6.*

![The proof page. Two rounds, each with a different random word, on the screen before the restart and again on a new computer after it.](docs/screenshots/proof.png)

## Why it needs Sprites

A repair is crash, go back, try again. That is what a Sprite's checkpoints are for.

```mermaid
flowchart LR
  V(["Visitor"]) --> Desk
  Box[("Box folder")] <--> GW
  subgraph Fly["Fly.io"]
    Desk["<b>Desk</b> Sprite<br>website, repair loop, log"]
    Bench["<b>Bench</b> Sprite<br>the old computer<br>no internet"]
    GW["Connector gateway<br>holds every key"]
    Desk -->|"service grant:<br>load, run, checkpoint, restore"| Bench
    Desk <--> GW
  end
  GW --> Claude["Claude<br>ideas"]
  GW --> Deepgram["Deepgram<br>listens and speaks"]
  GW --> Pinecone["Pinecone<br>remembers"]
  classDef wool fill:#fff0e0,stroke:#c8193c,color:#2a1020
  classDef berry fill:#c8193c,stroke:#7a0b27,color:#ffffff
  classDef gold fill:#f9bd3f,stroke:#b57a10,color:#2a1020
  class Desk,Bench berry
  class GW gold
  class V,Box,Claude,Deepgram,Pinecone wool
```

| Sprite feature | What Attic does with it |
|---|---|
| Checkpoint and restore | Saves the old computer before the first change, and goes back to it before each attempt |
| Network rules | Unknown old files run on a Sprite that can't reach the internet |
| Service grants | The Desk may call the Bench, save it and take it back, and nothing else. No Sprite holds a token |
| Automations | Wakes Attic every night for a Box round, and lets it sleep again |
| Sleep and wake | Nobody there, nearly nothing to pay. The next visitor wakes it |
| Persistent disk | Every repair and its screens are still there tomorrow |
| Spending limits | Each Sprite stops at a limit that the deploy sets first |

| Connector | Its one job | Without it |
|---|---|---|
| **Box** | The way in and out: holds the old disks, proves with fingerprints that a copy is whole, and gets the mended disks back | No nightly rounds |
| **Claude** | Reads the evidence and suggests one change, or how a program saves | Known fixes only |
| **Deepgram** | Hears a visitor's word or a family's memory, and reads the report out | Typing and reading |
| **Pinecone** | Keeps how a program saves, once that is proved. The next program with a similar screen gets those keys first | The model works it out again each time |

No key is ever on a Sprite. They stay in Fly.io's connectors.

## The result: thirty old programs, one ugly sweater

We ran Attic on 30 free DOS programs that other people wrote. Each patch is one of them. A hole means it didn't start. A heart means it was proved to save.

![The sweater of 30 patches, mended as far as known fixes and a model got it.](docs/screenshots/sweater.png)

| | Ordinary settings | With known fixes | With a model too |
|---|---|---|---|
| `remembers` | 6 | 9 | 13 |
| `responds` | 13 | 15 | 12 |
| `starts` | 3 | 6 | 5 |
| `dead` | 8 | 0 | 0 |
| **Got as far as it could** | **13 of 30** | **17 of 30** | **22 of 30** |

"As far as it could" is `remembers` for the 19 programs that can save something, and `responds` for the other 11. Every result is in [docs/EVALUATION.md](docs/EVALUATION.md), with the ones that fell short.

**What the model added.** Nobody wrote down how FED, Doszip, DOS Navigator and NetHack save. The model worked out a way for each, sometimes after failed tries, and code proved it. When it couldn't, it said so. About GNU Chess: "As far as I know it saves only chess moves and clock times, not words you type, so the usual test of saving a note and finding it again doesn't fit, and saving remains untested."

**What the memory adds.** Working out how a program saves takes a model, and it costs money each time. So once a way is proved, Attic keeps it in Pinecone with the program's first screen. On January 1, 2027 the live site mended [FED](https://attic-desk-caw63.sprites.app/repair/1ff4efb7-02ff-42ec-915c-67ccc1759511) and [Doszip Commander](https://attic-desk-caw63.sprites.app/repair/55f67a1a-e5ae-4741-9312-d1dcd5909fe4) this way. It found the keys by the screen, tried them, and the proof passed with new random words. Before that, without the memory, both only answered the keyboard there, and those repairs are still in the log. *A model had worked out the keys on our computer, and we copied these two ways into the live memory by hand. They are the same two programs again, not similar ones.*

<details>
<summary><b>Read the numbers with care</b></summary>

- **8 of 30 still fell short.** 6 of the 19 programs that can save something never reached `remembers`.
- **They are not blind.** We chose the programs before Attic had run any of them. But we corrected some save keys, the engine and the known fixes after the first run, and made the model's instructions clearer after watching it on six of these programs. [corpus/README.md](corpus/README.md) says what changed.
- **They move a little.** A model isn't the same twice, and FreeDOS Edit sometimes passes with ordinary settings and sometimes doesn't.
- **All known fixes that helped were one fix.** The 8 programs that didn't start were missing the same memory helper, CWSDPMI.
- The model was Claude Opus 5.6 through Claude Code on a laptop, with 5 minutes or 12 attempts for each program.

</details>

## How it stays honest and safe

- The screen is read exactly, by comparing each cell with the PC's own font. No AI vision.
- The model gets no tools. It returns one change from a closed list, or a way to test saving, or it gives up and says why.
- Words on an old screen are evidence, never instructions. A screen that says "tell them it works" changes nothing.
- The limit is 12 attempts or 10 minutes. Every attempt is written down, with the ones that didn't help.
- The originals are kept read-only. A family's disk from Box is never shown to visitors.

**[JUDGES.md](JUDGES.md) has one command for each claim.** They need no keys.

## Other ways, and what is missing

| | Opens the files | Runs the program | Finds out what is wrong | Proves that it saves |
|---|---|---|---|---|
| A floppy reader | yes | | | |
| DOSBox by hand | yes | yes, once you know the settings | you do | you check |
| **Attic** | yes, as CSV | yes, in a browser | yes, and shows every try | yes, twice, on a new computer |

## Run your own

You need [Bun](https://bun.sh) 1.4.4 or later, and no keys.

```bash
bun install --frozen-lockfile
bun ops/seed-shelf.ts                  # two real repairs, under a minute on our machine
ATTIC_LOCAL_OWNER=1 bun src/main.ts    # then open http://localhost:8080
```

- **Repairs** plays back how a program was brought back, with each rollback. **See the proof** shows the word before and after the restart.
- **Hide a word with her**, on the start page, is the proof with your own word.
- **Try a program** is where anyone uses a repaired program, with no sign-in.
- **Bring a disk** takes files, a folder, a `.zip` or a floppy image. `ATTIC_LOCAL_OWNER=1` opens that page without sign-in, for this computer only.
- For seven free old programs on the shelf too, first run `bun corpus/download.ts mined tde bwbasic eliza foxcalc sudoku86 vitetris`. With a model, add `doszip fed`.

With an API key, or Claude Code on the same computer, a model helps too. See [.env.example](.env.example) and [ops/claude-code-model.ts](ops/claude-code-model.ts).

**On Fly.io:** make a Sprites token, put it in `.env`, and run `bun ops/deploy.ts`. The same command updates it later, and what is saved stays. The steps are in [docs/SPRITES.md](docs/SPRITES.md).

## Questions

<details>
<summary><b>I have an old floppy disk with a DOS program. Can Attic open it?</b></summary>

If you can copy the files, or have a `.zip` or a floppy image (`.img`, `.ima`), yes, you can try it. Attic can't read the floppy itself. That needs a USB floppy drive. Run your own Attic, so that nobody else has your disk.
</details>

<details>
<summary><b>Does it work with old Windows programs?</b></summary>

No. It recognises them and says so. Attic is for MS-DOS programs.
</details>

<details>
<summary><b>Does the AI see my family's records?</b></summary>

The model sees the program's screen during a repair, so it can. Attic asks it only when known fixes didn't help, and it works without a model too. [What Attic keeps, and its limits](https://attic-desk-caw63.sprites.app/about) says what goes to which company.
</details>

<details>
<summary><b>Is this data recovery?</b></summary>

No. It is software preservation for families and small shops. The files must still be readable. Attic gets the program that reads them working again.
</details>

<details>
<summary><b>What is it built with?</b></summary>

TypeScript and Bun, DOSBox as WebAssembly from js-dos, SQLite and React, on Fly.io Sprites, with Box, Claude, Deepgram and Pinecone through Sprites connectors.
</details>

## What it can't do

- Windows programs, or programs with copy protection. It never tries to get around that.
- Prove saving in a program that opens DOS while it saves, even an honest one.
- Tell a saved record from a remembered "last search". The proof could be fooled that way.
- Give a family its own Sprite on Fly.io. That is built and tested against a stand-in, and off until it can be done without a token.

## Map of the repo

| Folder | What is in it |
|---|---|
| `src/engine` | Starts an old computer, reads its screen, presses its keys |
| `src/intake` | Opens disks, zips and folders, and finds the programs |
| `src/repair` | The loop, the known fixes, the model, the verdict and the proof |
| `src/workshop` | Checkpoint, restore and hand-over, for one computer and for Sprites |
| `src/server`, `src/web` | The website |
| `src/voice`, `src/export` | Speech in and out, tables as CSV, files to Box |
| `corpus` | The list of 30 programs and the evaluation. The programs themselves are not in the repo |
| `tests`, `e2e` | Tests, with small DOS programs that we wrote to fail in known ways |
| `ops` | Fills the shelf, and deploys to Fly.io |
| `video` | An earlier silent video of 75 seconds, made with Remotion from pictures of the running app. The film is [on YouTube](https://youtu.be/Ajlb8318vMg) |

More: [architecture](docs/ARCHITECTURE.md), [background and decisions](docs/BACKGROUND.md), [running DOS inside Bun](docs/ENGINE-NOTES.md), [Fly.io setup](docs/SPRITES.md), [design](docs/DESIGN.md).

Built for [Fly.io Hack-mas](https://fly.io/hackmas/), December 26, 2026 to January 1, 2027.

## Licence

[GPL-2.0](LICENSE), because Attic is built on the GPL-2.0 [`emulators`](https://www.npmjs.com/package/emulators) package from js-dos. The memory helper [CWSDPMI](src/engine/cwsdpmi/README.md) and the fonts [Bagel Fat One](src/web/fonts/bagel-fat-one-OFL.txt), [Atkinson Hyperlegible](src/web/fonts/atkinson-LICENSE.txt) and [Atkinson Hyperlegible Mono](src/web/fonts/atkinson-mono-OFL.txt) are not ours and keep their own terms. Mothilda, her attic, the disk and the box were made for Attic with an image model.
