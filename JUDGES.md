# For judges

The live site is https://attic-desk-caw63.sprites.app. On the start page, pick a word and watch it being saved, thrown away with its computer, and found on a new one. The [Box page](https://attic-desk-caw63.sprites.app/box) lists the rounds that really ran.

Each row is one claim, the code behind it and a command that checks it. Run `bun install --frozen-lockfile` first. You need [Bun](https://bun.sh) 1.4.4 or later, and no keys. Look for the test name in the output.

Most of these tests start real DOS programs in the emulator, so a file can take up to about a minute.

## Claims

| Claim | File | Command | Test to look for |
|---|---|---|---|
| It never calls a program fixed without proof. Nine ways to only pretend to save all stay below `remembers` | [src/repair/proof.ts](src/repair/proof.ts) | `bun test tests/proof.test.ts` | `a program that only pretends to save never reaches remembers` |
| Something that only looks like a proof doesn't count, and neither does a proof from another machine | [src/repair/judge.ts](src/repair/judge.ts) | `bun test tests/judge.test.ts` | `nothing but a real proof counts` |
| `remembers` means a random word came back after a restart, twice, with two different words | [src/repair/proof.ts](src/repair/proof.ts) | `bun test tests/judge.test.ts` | `remembers: a random word came back after a restart, twice` |
| The model can't decide that a program works, even when it says so | [src/repair/model.ts](src/repair/model.ts) | `bun test tests/model.test.ts` | `a model that obeys the screen, and says it works, changes nothing` |
| The model never sees the random word | [src/repair/model.ts](src/repair/model.ts) | `bun test tests/model.test.ts` | `a plan from the model still has to pass the proof, and it never sees the word` |
| When the model gives up, its reason is kept, and the verdict stays what code said | [src/repair/loop.ts](src/repair/loop.ts) | `bun test tests/model.test.ts` | `when the model gives up, its reason is kept and the verdict stays` |
| The model gets no tools, and words on an old screen stay marked as evidence | [src/repair/model.ts](src/repair/model.ts) | `bun test tests/model.test.ts` | `text on the screen can't leave the evidence, and gets the model no tools` |
| It repairs, rolls back what didn't help, and keeps what did | [src/repair/loop.ts](src/repair/loop.ts) | `bun test tests/repair.test.ts` | `TOOFAST is slowed down until it runs` |
| It never tries the same machine twice, and stops at its limits | [src/repair/loop.ts](src/repair/loop.ts) | `bun test tests/repair.test.ts` | `it stops, and says why` |
| After a rollback, the disk matches byte for byte (folder copies on one computer) | [src/workshop/local.ts](src/workshop/local.ts) | `bun test tests/workshop.test.ts` | `after a restore, the disk matches byte for byte` |
| The screen is read exactly on six old graphics cards | [src/engine/screen.ts](src/engine/screen.ts) | `bun test tests/engine.test.ts` | `is read exactly on a cga card`, and five more |
| A hung program is stopped on time, and two computers don't mix | [src/engine/machine.ts](src/engine/machine.ts) | `bun test tests/engine.test.ts` | `a hung program is killed within its time limit` |
| Unsafe archives are refused | [src/intake/zip.ts](src/intake/zip.ts) | `bun test tests/intake.test.ts` | `unsafe archives are refused` |
| The originals are kept read-only, and any change to them is noticed | [src/intake/originals.ts](src/intake/originals.ts) | `bun test tests/intake.test.ts` | `originals are kept read-only and any change is noticed` |
| Strangers can't see a private repair or use the owner's pages | [src/server/app.ts](src/server/app.ts) | `bun test tests/server.test.ts` | `strangers are refused, whatever they ask for` |
| The limits hold when many visitors come at once | [src/server/limits.ts](src/server/limits.ts) | `bun test tests/server.test.ts` | `many visitors at once: the limits hold, and nothing leaks` |
| Someone else who is signed in is still refused (tokens we signed ourselves, not real Clerk ones) | [src/server/clerk.ts](src/server/clerk.ts) | `bun test tests/clerk.test.ts` | `a stranger who is signed in is refused` |
| Error reports hold no screen text, file names or addresses | [src/privacy.ts](src/privacy.ts) | `bun test tests/errors.test.ts` | `a report says what kind of error it was and where, and nothing that was on the disk or the screen` |
| Everything else works with voice turned off | [src/voice/deepgram.ts](src/voice/deepgram.ts) | `bun test tests/voice.test.ts` | `with Deepgram turned off, everything else works and the voice routes say so` |
| A way to save that was proved once is found again by its screen, and works without a model (stand-in for Pinecone) | [src/repair/memory.ts](src/repair/memory.ts) | `bun test tests/memory.test.ts` | `a way to save that was proved once is tried by itself the next time, without a model` |
| A voice note next to a disk in Box reaches the repair, and no visitor sees the words (stand-ins for Box and Deepgram) | [src/server/rounds.ts](src/server/rounds.ts) | `bun test tests/voice-notes.test.ts` | `a recording next to a zip tells the repair what the family remembers, and no stranger sees the words` |
| A voice note that can't be used never costs the repair, and the report says why (same stand-ins) | [src/server/rounds.ts](src/server/rounds.ts) | `bun test tests/voice-notes.test.ts` | `whatever goes wrong with a recording, the repair goes on and the report says why` |
| A visitor can say their word. Only the word comes back, within small limits (stand-in for Deepgram) | [src/server/app.ts](src/server/app.ts) | `bun test tests/voice.test.ts` | `a visitor's spoken word comes back alone, and only a short recording from our own page is taken` |
| A poisoned record in the repair memory changes nothing, and nothing from a private repair is sent (stand-in for Pinecone) | [src/repair/memory.ts](src/repair/memory.ts) | `bun test tests/memory.test.ts` | `a poisoned record changes nothing`, and `nothing from a private repair is sent, unless the owner turns that on` |
| The owner can delete a repair with its disk and the family's copy, and nothing of another repair goes | [src/server/app.ts](src/server/app.ts) | `bun test tests/delete.test.ts` | `everything about a repair goes, and nothing about another one` |
| Only the owner can send a brought disk to Box, as it was brought (stand-in for Box) | [src/server/app.ts](src/server/app.ts) | `bun test tests/box.test.ts` | `the owner can send the disk as it was brought, and nobody else can` |
| Whoever has the family link can take the files home, and nobody else can | [src/server/app.ts](src/server/app.ts) | `bun test tests/export.test.ts` | `nothing outside the family's disk can be fetched, and nothing without the link` |
| A visitor's own word is typed, saved and found again on a new computer, and a word that isn't there is never called found | [src/server/word.ts](src/server/word.ts) | `bun test tests/word.test.ts` | `a word that isn't there is never called found` |
| A Box round mends a new disk, puts the result next to it and leaves the original alone (stand-in for Box) | [src/server/rounds.ts](src/server/rounds.ts) | `bun test tests/rounds.test.ts` | `a zip in the folder comes back mended, with a report, and a second round does nothing` |
| A family's disk in Box is never shown to visitors, and only the owner starts a round | [src/server/rounds.ts](src/server/rounds.ts) | `bun test tests/rounds.test.ts` | `a family's own disk is never shown, whatever it is called` |

## Fly.io

Seen on the real Fly.io on January 1, 2027, Pacific time:

- FED and Doszip Commander mended from the real Pinecone memory, with no model: [48 seconds and 3 attempts](https://attic-desk-caw63.sprites.app/repair/1ff4efb7-02ff-42ec-915c-67ccc1759511), [37 seconds and 2 attempts](https://attic-desk-caw63.sprites.app/repair/55f67a1a-e5ae-4741-9312-d1dcd5909fe4). A model had worked out the keys on our computer, and we copied them into the memory by hand
- a save of the Bench took 0.35 seconds, and going back to it 2.8 seconds
- four free programs went through Box in three rounds, of 47 seconds, 2 minutes and 46 seconds: [MinEd](https://attic-desk-caw63.sprites.app/repair/b3c98bf9-8078-43eb-9d85-c2b2186ad9f1), [Doszip Commander](https://attic-desk-caw63.sprites.app/repair/e5c34e9b-1594-4f9d-ac65-ac6c137d21ca), [FED](https://attic-desk-caw63.sprites.app/repair/2ea6a3e9-c84b-40cf-9d66-31ac8f6ded4c) and [Pico](https://attic-desk-caw63.sprites.app/repair/00058f21-3863-4b88-aaa0-ad21e5a8dc13). All four ended as `remembers`, with four files written back for each and the originals unchanged
- a schedule started one more Box round at 11:46 PM, with nobody there. It proved two more free programs in 2 minutes 10 seconds: [setedit](https://attic-desk-caw63.sprites.app/repair/4686115c-5512-44ce-b6da-ac41916e6fd4) and [Bywater BASIC](https://attic-desk-caw63.sprites.app/repair/8e597ab7-9960-43b5-a87d-2c220dde54d9). We had put the disks in Box and set the time
- a visitor's word was found on a new computer after about 15 seconds
- the Desk was refused when it tried to run a command on the Bench, and the Bench could not reach the internet

The tests below check what our code sends, against a stand-in. The first three differences that we met on the real one are in them now.

| Claim | File | Command | Test to look for |
|---|---|---|---|
| A whole repair works through checkpoints and restores | [src/workshop/sprite.ts](src/workshop/sprite.ts) | `bun test tests/sprite.test.ts` | `a whole repair works across two Sprites, with real restores in between` |
| The family gets a fork with another label and a secret link (not run on Fly.io yet) | [src/workshop/sprite.ts](src/workshop/sprite.ts) | `bun test tests/sprite.test.ts` | `the family gets a fork that the Desk can't reach, with a secret link` |
| A fork never holds another family's files (not run on Fly.io yet) | [src/server/bench.ts](src/server/bench.ts) | `bun test tests/sprite.test.ts` | `a fork holds one family only, never the one before` |
| The deploy script sends no key to a Sprite | [ops/deploy.ts](ops/deploy.ts) | `bun test tests/deploy.test.ts` | `no key reaches a Sprite` |
| The Bench is cut off from the internet before it runs anything | [ops/deploy.ts](ops/deploy.ts) | `bun test tests/deploy.test.ts` | `the Bench loses the internet before it runs anything` |

"Real restores" in the first test name means that the disk is really put back. Fly.io in it is the stand-in.

## The numbers

[docs/EVALUATION.md](docs/EVALUATION.md) is written by a script from [docs/evaluation.json](docs/evaluation.json), with every failure. To try two of the programs yourself, without writing anything:

```bash
bun corpus/download.ts mined eliza     # needs git and gitlab.com
bun corpus/evaluate.ts mined eliza
```

On our machine that gives `dead -> remembers` for `mined` and `responds -> responds` for `eliza`.

The model column needs a model. With Claude Code signed in on your computer:

```bash
bun ops/claude-code-model.ts &
bun corpus/download.ts fed
ATTIC_MODEL=claude-opus-5-6 ATTIC_MODEL_URL=http://127.0.0.1:8791 bun corpus/evaluate.ts fed
```

On our machine that gives `dead -> responds -> remembers`, in up to 5 minutes.

## Known limits, worst first

1. It has not run on Fly.io, or on a real family's disk. The real model was asked through Claude Code on a laptop, not through a Sprites connector.
2. 8 of the 30 measured programs fell short of what they can do. The numbers are not blind, and they move a little from run to run. [README.md](README.md#the-result) says why.
3. Without a model, someone has to tell Attic which keys save a record. If nobody does, it stops at `responds`.
4. A word that a program keeps as its "last search" looks the same as a saved record, so the proof could be fooled that way.
5. A program that opens DOS while it saves can't be proved, even if it is honest.
6. Sign-in, voice, error reports, the repair memory and Box have never met the real services.
7. DOS programs only. The mouse and sound have not been tested.
