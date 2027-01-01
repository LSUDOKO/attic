# Fly.io notes

From the official docs, read December 24 to 27, 2026. **None of these commands has been run for this project yet.** Replace `my-org`.

## Put Attic on Fly.io

You need:

- A Fly.io account. Without a card, the $1 credit ends after 7 days.
- `fly` version 0.5.34 or later, then `fly auth login`.
- The Anthropic connector, and the Deepgram connector if you want voice. Limit both to the Sprite label `desk`, with "Allow all sprites" off. Fly.io's dashboard has a page for connectors.
- A token from `fly.io/dashboard/ORG/sprites/tokens`. **Don't put it in chat or in a file that Git keeps.**
- In `.env`, the public values you have: `ATTIC_MODEL`, `CLERK_PUBLISHABLE_KEY`, `CLERK_JWT_PUBLIC_KEY`, `ATTIC_OWNER_ID`, `SENTRY_DSN`. Each one is optional.

Then, from a clean checkout of `main`:

```bash
ATTIC_SPRITES_TOKEN=... bun ops/deploy.ts
```

The script:

1. makes `attic-desk` and `attic-bench`, and stops if a Sprite with that name isn't ours
2. installs Attic on the Bench, takes away its internet, and checks that it is really gone
3. lets the Desk, and nothing else, reach the Bench
4. stores the token in a connector that only the Desk can use, so no key is on any Sprite
5. repairs the shelf programs on the Desk, the first time only. With `ATTIC_MODEL` and the Anthropic connector it adds two that only a model can prove, `doszip` and `fed`
6. opens the Desk to the public and prints its address

### Two more connectors, if you want them

**Not tried yet.** The steps come from Fly.io's connector list and Pinecone's documents, read December 27, 2026. Do this before the first `ops/deploy.ts`, because the shelf is repaired only once and its repairs are what fill the memory.

In the Fly.io dashboard, select the organization, then Sprites, Connectors, Add connector. For each one, open its access settings, turn "Allow all sprites" off, set the Sprite label to `desk` and save. `ops/deploy.ts` finds the connectors by itself and gives their addresses to the Desk.

- **Pinecone**, the repair memory. Paste a Pinecone API key that can list, describe, read and write indexes. In Pinecone, create a document index called `attic-memory` whose schema is `{"fields": {"failure": {"type": "string", "embed": {}}}}`. The embedding can't be added to an index later. Only shelf repairs use the memory. `ATTIC_MEMORY_PRIVATE=1` in `.env` lets the disks you bring use it too, and then the last screen of a failed run, which can hold names, goes to Pinecone.
- **Box**, "Send the files to Box". Continue with Box and approve file access. This gives read and write access to everything in that Box account, not to one folder, so use an account that has nothing else in it. One upload can be 50 MiB at most.

**Two Box buttons.** The owner sees "Keep the old disk safe in Box" on a repair page. It runs on the Desk, which has the connector, so it is the one that works on Fly.io. It sends the files as they were brought. The family's own button, "Send the files to Box", shows only when everything runs on one computer: a Family Sprite has the label `family`, no internet and no connector. Giving it one would let every family's Sprite read that whole Box account, so we don't.

To check on a Sprite: `sprite-env connectors find box` and `sprite-env connectors find pinecone` print an example call. Compare the paths with the constants at the top of `src/export/box.ts` and `src/repair/memory.ts`.

Run it again to put up a newer version. What is saved on the Desk stays. When a key or connector is missing, it says so at the end, and Attic works without that part.

After the first time, put the printed address in Clerk as an allowed origin. If you use your own domain, set `ATTIC_URL` to it and run the script again.

Checked so far: the order and contents of every call, against a stand-in in `tests/deploy.test.ts`, and the install and start commands for real in an empty home folder. **Not checked:** the whole script against Fly.io.

Going over $5 in a month bills the whole month from the first cent. Check usage daily.

## The same by hand

```bash
fly sprites create -o my-org attic-desk  --label desk  --skip-console
fly sprites create -o my-org attic-bench --label bench --skip-console

# Bench service: internal only
fly sprites services register -o my-org attic-bench bench --port 8080 --protocol http --restart always -- /bin/sh -c 'cd ~/attic && ATTIC_ROLE=bench bun src/main.ts'

# Let the Desk use it, at http://bench--attic-bench.sprite.internal/
fly sprites grants create -o my-org desk-to-bench --service bench --source-label desk --target-label bench

# Save, roll back, hand over
fly sprites checkpoint create -o my-org -s attic-bench --comment "clean machine"
fly sprites restore -o my-org -s attic-bench v1
fly sprites fork -o my-org attic-bench --checkpoint v1 --name attic-family

# Only the Desk is public
fly sprites config update -o my-org attic-desk --url-auth public
```

The same actions over HTTP use `https://api.sprites.dev/v1` with the header `Sprites-Api-Version: 2026-12-01`:

- `POST /sprites/NAME/checkpoint` with `{"id":"before-3"}`
- `POST /sprites/NAME/restore` with `{"id":"before-3"}`
- `POST /sprites/NAME/fork`
- `POST /sprites/NAME/policy/network` with `{"rules":[…]}`

## Facts to design around

- A restore replaces the disk and services and restarts the Sprite. Memory is not saved in a checkpoint.
- A fork copies network rules, labels and automations. **Grants match by label, so a fork of the Bench is also reachable from the Desk.** Give the Family Sprite a different label.
- A Sprite sleeps after 30 seconds with no open connection. An open WebSocket keeps it awake, which costs money, so close idle screens.
- Listen on `0.0.0.0`.
- Limits: 30 restores or forks a minute, 100 checkpoints, 100 MB for a request body.

## Open questions

1. Does the gateway pass our `Sprites-Api-Version` header and the long answers of a fork through? The docs say a custom API connector takes any HTTP API with a token, so `ops/deploy.ts` makes one.
2. With all outgoing traffic denied, can the Bench still answer the Desk?
3. How long does a restore take before the service answers again?
4. Does a Sprite fall asleep in the middle of a long repair? The Bench has an open request from the Desk during each run, and the docs say an open connection keeps it awake. Not seen for real.
5. Can a Sprite with all outgoing traffic denied still reach the connector gateway? The docs we read don't say.

## Answered by others

Read on January 1, 2027 in public projects that say they run on Sprites. We have not seen these for ourselves yet.

| Question | Answer | Who says so |
|---|---|---|
| Which header holds a visitor's own address? | `Fly-Client-IP`. 45 requests with 45 made-up values all counted as one address, so Fly.io replaces what a visitor sends. `ops/deploy.ts` uses it | [alleyboss](https://github.com/crypto-mma/alleyboss) |
| Which paths does the Box connector take? | Folders at `/2.0/folders`, uploads at `/upload/files/content`. `/upload/api/2.0` does not work | [cant-open](https://github.com/anudeep-bonagiri/cant-open), [second-take](https://github.com/KingClaszzz/second-take), [undodo](https://github.com/Akarshkushwaha/undodo) |
| Does the Pinecone connector pass the Documents API on? | Yes, at `/indexes/NAME/namespaces/SPACE/documents/…` | [undodo](https://github.com/Akarshkushwaha/undodo), [krampus](https://github.com/mg-mg-mg/krampus) |

Decided: relatives have no Fly.io account, so the Family Sprite is public and a long random name in the link lets them in. Our own server checks it.
