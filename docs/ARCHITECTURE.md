# Architecture

## Parts

```mermaid
flowchart LR
  Owner([Owner]) -->|"brings a disk"| Desk
  Visitor([Visitor]) -->|"uses the shelf"| Desk
  Desk["Desk Sprite<br>website, repair loop, log, shelf"] -->|"load, change, run"| Bench["Bench Sprite<br>the computer being repaired"]
  Desk --> GW["Connector gateway<br>holds the keys"]
  GW --> Model["AI model"]
  GW --> Voice["Deepgram"]
  GW --> Memory["Pinecone"]
  Desk -->|"checkpoint, restore, with a service grant"| Bench
  Bench -.->|"fork, not on the live site"| Family["Family Sprite<br>the family's own copy"]
  FamilyUser([Family]) -->|"long secret link"| Family
```

The Desk and the Bench run on Fly.io like this. The Family Sprite is built and tested against a stand-in only. On one computer everything runs as `ATTIC_ROLE=all`.

One Bun program with three roles, chosen by `ATTIC_ROLE`.

| Role | Does | Internet | Connectors | URL |
|---|---|---|---|---|
| `desk` | Website, repair loop, attempt log, the owner's originals. Also runs the shelf programs for visitors | Yes | Model, Deepgram, Pinecone, Box | Public, with owner pages behind sign-in |
| `bench` | Runs the old computer being repaired | None | None | None, internal only |
| `family` | Runs the repaired computer for the family | None | None | Open to anyone who has the link. A long random name in it is the only lock |

Three Sprites is the Free plan's limit. Each hand-over makes a new Family Sprite, so a second family needs a bigger plan. On a laptop, `ATTIC_ROLE=all` runs everything in one place and uses folder copies instead of checkpoints.

The attempt log lives on the Desk because a restore wipes the Bench's disk.

## Stack

| Part | Choice |
|---|---|
| Runtime, server, bundler, tests | Bun. `Bun.serve`, `bun:sqlite`, `bun test` |
| Page | React, bundled by Bun. No Next.js and no CSS framework |
| Old computer | `emulators` (DOSBox in WebAssembly), one subprocess for each machine |
| Checking outside data | `zod` |
| Owner sign-in | Clerk. Verify the session with Clerk's **public** key, so no secret key is needed on a Sprite |
| Error reports | Sentry, with screen text, file names and personal details removed |

Ask before adding any other dependency.

## Main types

```ts
type Verdict = "dead" | "starts" | "responds" | "remembers";

type MachineConfig = {
  cycles: number;              // CPU speed
  memoryMb: number;
  machine: "svga_s3" | "vgaonly" | "ega" | "cga" | "tandy" | "hercules";
  xms: boolean; ems: boolean; umb: boolean;
  loadfix: boolean;
  dpmi: boolean;               // lends the memory helper CWSDPMI, from drive Y
  sound: "none" | "sb16";
  env: Record<string, string>;
  workDir: string;
  command: string;             // which file to run
};

// The only things a repair may change. A closed list, so every change can be explained and undone.
type Change =
  | { kind: "set"; field: keyof MachineConfig; value: unknown }
  | { kind: "makeFolder"; path: string }
  | { kind: "copyFile"; from: string; to: string }
  | { kind: "answerPrompt"; whenScreenHas: string; keys: KeyStep[] };

type KeyStep = { type: "text"; text: string } | { type: "key"; key: string } | { type: "waitFor"; text: string };

type Evidence = {
  config: MachineConfig; answers: Answer[];   // the machine that ran. A proof only counts for the same one
  screens: ScreenShot[];       // exact text when readable, always a picture
  files: string[]; folders: string[]; filesChanged: string[];
  exitedToPrompt: boolean;     // it ended, or a DOS prompt could be seen
  promptSeen: boolean;         // at any moment we looked
  openedDos: boolean;          // it started COMMAND.COM after our first key, even if nothing showed
  hung: boolean;
  stayed: boolean;             // its first screen was still up after a quiet wait
  stepsDone: number;
  answeredTo: string | null;   // the probe key that changed a still screen
};

type Attempt = {
  number: number; reason: string; change: Change | null;   // null for the first run, and for a new way to save
  before: MachineConfig; evidence: Evidence; verdict: Verdict;
  decidedBy: "start" | "known-fix" | "memory" | "guess" | "model" | "owner";
  proof: { plan; rounds; failed } | null;
  kept: boolean;               // false means it was rolled back
  tookMs: number;
};
```

## Repair loop

```mermaid
flowchart LR
  Clean["Checkpoint the<br>clean machine"] --> Restore["Restore it, apply the<br>kept changes and the new one"]
  Restore --> Run["Run it. If it lives and<br>the keys are known, try the proof"]
  Run --> Judge{"Code sets<br>the verdict"}
  Judge -->|"got further"| Keep["Keep the change"]
  Judge -->|"did not"| Drop["Roll it back"]
  Keep --> Next["Choose ONE new change:<br>known fix, memory, model, guess"]
  Drop --> Next
  Next --> Restore
  Judge -->|"proved, a limit,<br>or nothing left"| End["Stop, say what was tried.<br>A family copy if it responds or remembers"]
```

1. **Intake.** List the files, find the DOS programs, guess the main one. Keep the originals read-only, with a checksum.
2. **Baseline.** Checkpoint the clean machine.
3. **Run.** Start with a config and gather evidence.
4. **Judge.** Code sets the verdict. The model is not asked. A screen that moves on its own, like a clock, is watched first. Only a change somewhere else after a key counts as an answer.
5. **Diagnose.** Try the table of known failures first. Examples: `Runtime error 200` means the CPU is too fast. `Packed file is corrupt` means `loadfix`. Then try what earlier repairs kept after a similar failure, if the memory is on. Ask the model only if nothing matches. When the model has no idea either, try a few settings that often help, and call them guesses.
6. **Change.** Exactly one `Change`. Restore, apply the kept changes plus the new one, and run again. Keep it only if the verdict improves, if a dead program now fails in a way we haven't seen, or if the proof got more steps done.
7. **Stop** at `remembers`, or at the limit: 12 attempts or 10 minutes by default. Also stop at `responds` if the program has nothing to save or there is no way to check saving, when nothing is left to try, or when the owner says so. Then say honestly what was tried. The disk always ends clean, with only the kept changes on it.

Never repeat a change that already failed with the same config.

The owner's family gets a copy at `responds` or `remembers`. The repair page says which, so a copy alone doesn't mean that saving was proved.

## Proof of life

1. A plan holds the keys to make a new record, with `{{TOKEN}}` where the text goes. It comes from the owner, from our program list or from the model. The model never sees the real value.
2. Code creates a random token that fits the field, types the keys and saves.
3. Code checks that a file on disk changed.
4. Code destroys the machine and starts a new one from disk.
5. Code follows the keys that open the record and looks for the token on the screen.

All five must pass. Run it twice with different tokens, each time from the same clean disk. A token that shows up only because it is still in a typing buffer or in the name of a file or folder doesn't count.

An independent review attacked this on December 27, 2026. It got two false `remembers` in the emulator, and `tests/proof.test.ts` now covers each one:

- **DOS did the remembering.** Keys opened a DOS prompt, hid it, and wrote the word with `echo`. Now the machine notices every `COMMAND.COM`, whether or not a prompt shows.
- **Only a folder had the name.** Folder names now count like file names.
- Only the last screen is searched, so paging through many screens of digits can't match by luck.
- A proof belongs to one machine. Another config or other start-up answers make it worthless.

A block cursor can hide the letter under it, so the last screen is looked at for one whole blink. A program that draws a prompt line of its own, with something under it, isn't taken for DOS. A real prompt is the last thing on the screen.

Known limits: a word that a program keeps as "last search" looks the same as a record. A program that opens DOS while saving can't be proved, even if it is honest.

### A visitor's own word

Anyone may pick a word and watch Attic save it in a shelf program, throw the computer away and find it on a new one (`src/server/word.ts`). It is the same round as above, with the visitor's word in place of the random one, on a fresh copy of the repaired disk. It is only a demonstration. One round with a chosen word is not a `Proof`, so it can't change a verdict.

- Only programs that reached `remembers`, with the plan that proved it. A `waitFor` with a number in it, after the word, is left out. It may count the letters of the first word, like `col 11`.
- 3 to 8 letters, A to Z. A word that already stands in a file, a file name or a recorded screen is refused, even inside a longer word. So `CAT` and `BOX` often are.
- At most 90 seconds. It takes the place of one computer, and counts like any other for the limits. A visitor may have one such run and one live computer.
- It runs on the Desk, like every computer for visitors. It never touches the Bench.
- With voice set up, a visitor can say the word. The recorder stops after 4 seconds. The longest word that fits is put in the box, and nothing is sent until they press the button. At most 200 KB, 10 recordings in 10 minutes for each address, and 200 a day for everyone. One that Deepgram didn't answer doesn't count for the day. Neither the recording nor the words are kept or logged.
- The word and its screens are kept in memory for 10 minutes, for that visitor only. The disk is deleted as soon as the run is over, or at the next start after a crash.

## Model use

- One function, `modelAdvisor()`, takes evidence and returns one `Change`, a way to make and find a record, or nothing. Anything else is refused, and it gets one more try.
- `ATTIC_MODEL` names the model. A refusal or an answer that was cut off counts as "no idea", and the loop goes on without it.
- The model has **no tools**. Text from the old program's screen and files is untrusted, so mark it as data and never follow it.
- Production goes through the Anthropic connector: `http://sprite.internal/v1/gateway/anthropic/<connection_id>/v1/messages`, with no key.
- Tests use a scripted stand-in. `ops/claude-code-model.ts` answers the same requests with Claude Code, on a computer that is signed in to it. The model column in [EVALUATION.md](EVALUATION.md) came from there.
- When the model gives up, its reason is kept with the repair and shown as its own words. Nothing is decided by it.

## Repair memory and Box

Both are optional, and off until a connector is set up. Box has run for real, with a whole round on January 1, 2027. Pinecone has too: that day the live site mended FED and Doszip Commander with ways to save that it found there, without a model. We had copied those two ways in by hand, from repairs on our computer.

**Memory** (`src/repair/memory.ts`, Pinecone). It keeps two things, in two namespaces of one index:

- `ways`: **how a program saves.** When a repair reaches `remembers`, Attic stores the keys that were proved, with the first screen of the program. A later program that runs, and whose keys nobody knows, asks for the one way whose screen is most like its own. That happens once in a repair, before the model. This is the part that matters most, because without a model Attic can't work out such keys at all.
- `repairs`: **what got past a failure.** Each change that was kept, with the last screen of the failure and the kind of program. A later repair that fails asks for the three most similar failures, once for each failure, after the known fixes and before the model.

Pinecone turns the screens into vectors itself, so two screens can match without sharing their words. What comes back must fit the same rules as an answer from the model, or it is dropped. It is only a suggestion: it is run, judged and rolled back like any other, and it can't touch the verdict. A way that comes back has to pass the whole proof again, with a new random word. The word itself is never stored. The log calls it "Remembered from an earlier repair", and names the program only when it is a free one on our list.

Asking sends the old screen away just as storing does, so a private repair does neither unless `ATTIC_MEMORY_PRIVATE=1`. Every disk that the owner brings is private, so without that setting only the shelf repairs use the memory. If Pinecone doesn't answer, the repair goes on without it. `ops/make-memory.ts` makes the index through the connector.

**A Box round** (`src/server/rounds.ts`). Box is the way in and the way out. The owner drops a `.zip`, a floppy image or a folder of loose files into one folder in Box, "Attic" unless `ATTIC_BOX_FOLDER` says otherwise. A round:

1. makes that folder if it isn't there, and lists it
2. picks at most 2 disks that are new, and takes each in with the same limits as an upload. Every download is checked against the sha1 that Box gave
3. runs the normal repair, for 8 minutes at most, with no copy for the family, because on Fly.io each of those is a Sprite that costs money
4. makes a new folder next to the original with `READ ME FIRST.txt`, `mended disk.zip`, `attic.conf` for DOSBox, a CSV of each readable table, and `attic-note.json`
5. asks Box for the original's sha1 again, and says whether it is the same

- **The folder's name tells the truth:** it ends in "mended", "runs, saving not proved" or "not mended". A disk that can't be mended or even opened gets the report with the reason, and no zip.
- **The zip** is the originals and the file changes that were kept. It has no test words. Most repairs change settings of the computer and not files, so those are in `attic.conf`. Nobody has tried that file in a normal DOSBox yet.
- **A voice note.** An audio file (`.mp3`, `.m4a`, `.wav`, `.ogg`, `.webm`, `.aac`, `.flac`) belongs to a zip or floppy image next to it with the same base name, or to the folder it lies in. In a folder a `.wav` stays on the disk, because it is more likely the old program's own. Attic listens to the first by name, 10 MB at most, and asks Box for the size before it fetches anything. The words, cut at 2,000 characters, become the repair's story, as if the owner had typed them: untrusted text for the model, which can't touch the verdict. The report says what was heard, or why the recording was not used. The repair goes on either way. No audio file of a loose folder goes on the DOS disk, not even one that belongs to the old program. The report names them, and a zip keeps everything that is in it. The result is also read out as `Listen first.mp3`. If that fails, it is left out.
- **Memory.** A disk is known by its id in Box and its sha1, or the ids, paths and sha1s of everything in a folder. The recordings next to a zip count too, so a voice note that comes later makes the disk new. The Desk's log holds what is done. The note in Box says the same, and is read back when the log doesn't know a disk, so a new Sprite does nothing twice. The note is uploaded last: a result without one was cut short, and is made again in another folder. A changed disk is a new one. One that fails 3 times is left alone.
- **Attic only reads and adds.** There is no code to change, delete or share anything in Box.
- **Starting one.** The owner does, or `ops/box-round.ts` on the same Sprite. The command does no work itself: it asks the Attic that is running, with a key that is written to `box-round.key` at each start and opens nothing else. So one program writes the log and uses the Bench. Nothing looks at Box in between, because that would keep the Sprite awake.
- **Who sees what.** A disk is public only when every file on it is exactly one of the free programs in `corpus/`, by checksum, or our own test programs. The title then comes from our list too. A family's table next to it makes it private, and so does a folder around it, because that name is theirs. A voice note always makes it private: the model hears the words, and its reasons could repeat them. Visitors get only the number of private disks. The names of files and folders in Box are for the owner.

**Box buttons** (`src/export/box.ts`). Two buttons put the files of a disk, and a CSV of each readable `.dbf`, in one new folder in the connected Box account. Each then says how many went and which did not.

- On a repair page, the owner sends the disk as it was brought, before any repair. This is the one that works on Fly.io, because the Desk has the connector.
- On the family's page, whoever has the link sends the files with everything saved since. This shows only where one place does everything (`ATTIC_ROLE=all`). The Family Sprite has no internet and no connectors, and `docs/SPRITES.md` says why it stays that way.

## Desk to Bench

- The Desk calls the Bench over Fly.io's internal network, using a service grant for the service `bench`.
- Checkpoint and restore go through `sprite-env`, Fly.io's own command in every Sprite, with one service grant for each. There is no token. The gateway refuses a connector for the Sprites API. Fork and the family's Sprite still need that API, so they are off on Fly.io.
- Restores are limited to 30 a minute. A restore restarts the Sprite, so wait until the service is ready again.
- `src/server/bench.ts` is all that the Bench answers: `GET /bench/boot`, and `POST /bench/load`, `/change`, `/run` and `/hand-over`. It has no pages. `boot` changes at every start, which is how the Desk sees that a restore is over.
- The family gets a fork of the Bench with another label, so the Desk can't reach it any more.
- The `sprite` version runs on the live site. Its tests use a stand-in that answers like the real one did.
- Hide this behind one interface with two versions, `local` and `sprite`:

```ts
interface Workshop {
  load(files: DiskFile[]): Promise<void>;
  checkpoint(label: string): Promise<string>;
  restore(id: string): Promise<void>;
  change(changes: DiskChange[]): Promise<void>;                    // folders and copied files
  run(job: RunJob): Promise<Evidence>;
  handOver(name: string, recipe: Recipe): Promise<{ url: string }>;  // the family's own copy
  forget(name: string): Promise<void>;                             // deletes that copy
}
```

## Server

One process, `src/server/app.ts`. Every answer is JSON, except live updates and the old computer itself.

| Route | Who | What |
|---|---|---|
| `GET /api/health` | anyone | Is it up, and what is it doing |
| `GET /api/settings`, `/api/shelf` | anyone | Public settings and programs |
| `GET /api/results` | anyone | The measured results in `docs/evaluation.json`, as they were written down |
| `GET /api/repairs`, `/api/repairs/:id` | anyone, public repairs only | The attempts, with screens |
| `GET /api/repairs/:id/events` | same | New attempts as they happen (server-sent events) |
| `GET /api/repairs/:id/report` | same, with voice set up | The report as speech, made once |
| `GET /api/repairs/:id/screen` | same | A picture of the last kept attempt, for the list |
| `POST /api/shelf/:slug/word` | anyone | Tries the visitor's own word. Answers with an id at once |
| `POST /api/shelf/hear-word` | anyone with our cookie, with voice set up | Turns a short recording into one word, or nothing. The rest of what was heard is not sent back |
| `GET /api/words/:id` | the visitor who started it | How that is going, step by step, with screens. The page asks once a second until it is over |
| `GET /api/live?shelf=` or `?family=` | anyone, or whoever has the family link | The old computer, over a WebSocket |
| `GET /api/family`, `/api/family/files`, `/api/family/file` | whoever has the family link | The files on the old disk, to take home. `.dbf` tables also as CSV |
| `POST /api/repairs/:id/box` | the owner, with Box set up | Sends the disk as it was brought to a new folder in Box. One at a time, 5 an hour |
| `POST /api/family/box` | whoever has the family link, with Box set up | Sends those files to a new folder in Box. One at a time, 5 an hour |
| `GET /api/box/rounds` | anyone, free programs only | What the last 50 Box rounds did. Private disks are a number. The owner sees every disk |
| `POST /api/box/round` | the owner, or `ops/box-round.ts` with its key, with Box set up | Starts a round and answers when it is over. Refused while a round or a repair runs |
| `GET /api/owner` | the owner | Which repair is running |
| `DELETE /api/session` | anyone | Sign out |
| `POST /api/session`, `/api/disks`, `/api/listen`, `/api/repairs`, `/api/repairs/:id/stop` | the owner | Sign in, bring a disk, tell its story, start or stop a repair |
| `DELETE /api/repairs/:id` | the owner | Delete a repair: its attempts, its spoken report, the family's computer, and the originals if no other repair came from that disk. Refused while it runs, and for a repair on the shelf |

Limits: 300 requests and 20 new computers a minute for each address, 500 visits a day, 6 computers at once, one computer and 10 minutes for each visitor, 4 hours at a time for a family, 60 keys a second, 6 open update streams. A request that changes something must come from our own page. A computer saves its disk every few seconds and when everybody has left.

## Security

| Risk | Protection |
|---|---|
| An old file carries a virus | It runs only in the emulator. The owner's files run on the Bench and the Family Sprite, whose network rules deny everything. Shelf programs, which we chose, run on the Desk, which has internet |
| Zip bombs, `../` paths | Limits: 50 MB in total, 2,000 files, 8.3 names, no links, no path escapes |
| A visitor reaches private data | The Desk serves visitors only shelf programs. The repaired disk is on the Family Sprite. The attempts of a private repair stay on the Desk, for the owner only |
| A visitor runs up the bill | One machine per visitor, a 10-minute limit, a daily cap, then recorded playback |
| A family's disk in Box becomes public | Only an exact match of every file with a free program on our list is shown, and that is checked again each time it is asked for |
| A stranger starts Box rounds | The owner, or a 72-character random key in a file that only the Desk's user can read. It is new at each start |
| Screen text runs as code in the page | Always render as text |
| Owner pages open to anyone | Clerk session **and** a match with `ATTIC_OWNER_ID`. With no keys set, owner pages stay shut in production. On your own computer, `ATTIC_LOCAL_OWNER=1` opens them |
| Private details in Sentry or logs | Send error types and ids only |

## Folders

```text
src/
  engine/     start a machine, read the screen, press keys, files
  intake/     unpack, identify programs, checksums
  repair/     loop, known fixes, model, proof of life
  workshop/   local and sprite versions
  server/     routes, sessions, limits, sign-in
  web/        pages
  voice/      Deepgram
  export/     old tables as CSV, zip files, files to Box and the report there
corpus/       list of free programs: source, licence, checksum (not the files), and the evaluation
tests/        fixtures and tests
e2e/          the whole app in a browser
ops/          fill the shelf, start a Box round, deploy to Fly.io
```
