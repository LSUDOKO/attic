# Fly.io notes

From the official docs, read December 24 to 27, 2026. **None of these commands has been run for this project yet.** Replace `my-org`.

## Put Attic on Fly.io

You need:

- A Fly.io account. Without a card, the $1 credit ends after 7 days.
- `fly` version 0.5.34 or later, then `fly auth login`.
- The Claude connector (linked billing) or the Anthropic connector (an API key), and the Deepgram connector if you want voice: on the pages, and for voice notes next to a disk in Box. Limit both to the Sprite label `desk`, with "Allow all sprites" off. Fly.io's dashboard has a page for connectors.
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

**A spending limit.** `ATTIC_DESK_CENTS=60` and `ATTIC_BENCH_CENTS=30` in `.env` make Fly.io stop a Sprite when it has cost that much in a month. The limit is set before anything is installed. It is checked every few minutes, so the real cost can go a little over. A stopped Desk means that the site is off.

### Two more connectors, if you want them

**Not tried yet.** The steps come from Fly.io's connector list and Pinecone's documents, read December 27, 2026. Do this before the first `ops/deploy.ts`, because the shelf is repaired only once and its repairs are what fill the memory.

In the Fly.io dashboard, select the organization, then Sprites, Connectors, Add connector. For each one, open its access settings, turn "Allow all sprites" off, set the Sprite label to `desk` and save. `ops/deploy.ts` finds the connectors by itself and gives their addresses to the Desk.

- **Pinecone**, the repair memory. Paste a Pinecone project API key. `ops/deploy.ts` makes the index `attic-memory` through the connector, before the shelf is repaired. Only shelf repairs use the memory. `ATTIC_MEMORY_PRIVATE=1` in `.env` lets the disks you bring use it too, and then the first and last screens of a run and the keys that saved a record, which can hold names, go to Pinecone. With a model too, FED is mended a second time at the end, from the memory alone, and that repair is in the public log.
- **Box**, "Send the files to Box". Continue with Box and approve file access. This gives read and write access to everything in that Box account, not to one folder, so use an account that has nothing else in it. One upload can be 50 MiB at most.

**Two Box buttons.** The owner sees "Keep the old disk safe in Box" on a repair page. It runs on the Desk, which has the connector, so it is the one that works on Fly.io. It sends the files as they were brought. The family's own button, "Send the files to Box", shows only when everything runs on one computer: a Family Sprite has the label `family`, no internet and no connector. Giving it one would let every family's Sprite read that whole Box account, so we don't.

**Box rounds every night.** Drop old disks into the folder "Attic" in Box. When there is a Box connector, `ops/deploy.ts` lets Fly.io start a round at 02:00 UTC. A night with nothing new costs about a minute of computer time. With a Deepgram connector too, a voice note next to a disk is written down and used, and the result is also read out. That costs Deepgram credit, for at most two disks a round. **Not tried yet.** By hand it is:

```bash
fly sprites automations create -o my-org attic-desk box-round --cron '0 2 * * *' --timezone UTC \
  --exec --after sleep_if_woken --timeout 45m -- /bin/sh -c 'cd ~/attic && ATTIC_DATA="$HOME/attic-data" PORT=8080 ~/.bun/bin/bun ops/box-round.ts'
fly sprites automations run -o my-org attic-desk box-round   # once, now
```

- The timeout is 5 minutes when you leave it out, which is too short. A round stops by itself after 30.
- The command doesn't get the settings of the service, so it needs `ATTIC_DATA` and `PORT`.
- It prints numbers and no names, and ends with an error when the round did.

To check on a Sprite: `sprite-env connectors find box` and `sprite-env connectors find pinecone` print an example call. Compare the paths with the constants at the top of `src/export/box.ts` and `src/repair/memory.ts`.

Run it again to put up a newer version. What is saved on the Desk stays. When a key or connector is missing, it says so at the end, and Attic works without that part.

After the first time, put the printed address in Clerk as an allowed origin. If you use your own domain, set `ATTIC_URL` to it and run the script again.

Run for real on January 1, 2027, the first time and as an update. An update takes one to three minutes, mostly for sending 2 MB. The shelf stays. Three things were different from what we had read, and are in `tests/deploy.test.ts` now:

- Stopping a service that isn't there answers 200, with `service_not_found` inside the list.
- Stopping a service on a Sprite that sleeps fails with `sprite_not_running`, so the script wakes it first.
- The gateway refuses a custom API connector for the Sprites API: "blocked: base URL targets the Sprites API itself". A Sprite controls another one with a service grant instead: `sprite.checkpoint` and `sprite.restore`, called with `sprite-env sprite checkpoint NAME ID`. That needs no token at all.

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

1. A Family Sprite needs a fork, new labels and a public address. Grants cover the fork only. Until there is a way without a token on the Desk, `ATTIC_SPRITES_API` stays empty and no family Sprite is made.
2. Can a Sprite with all outgoing traffic denied still reach the connector gateway? The docs we read don't say.

## Answered by our own Sprites, January 1, 2027

- With all outgoing traffic denied, the Bench still answers the Desk.
- A save takes 0.35 seconds. A restore takes 2.8 seconds, and the service answers 0.3 seconds later.
- The Bench stays awake during a repair, and sleeps by itself afterwards.
- The first deploy, with eleven programs repaired, an update, a Box round and our checks cost about 2.3 cents together, by Fly.io's own usage numbers.

## Answered by others

Read on January 1, 2027 in public projects that say they run on Sprites. We have not seen these for ourselves yet.

| Question | Answer | Who says so |
|---|---|---|
| Which header holds a visitor's own address? | `Fly-Client-IP`. 45 requests with 45 made-up values all counted as one address, so Fly.io replaces what a visitor sends. `ops/deploy.ts` uses it | [alleyboss](https://github.com/crypto-mma/alleyboss) |
| Which paths does the Box connector take? | Folders at `/2.0/folders`, uploads at `/upload/files/content`. `/upload/api/2.0` does not work | [cant-open](https://github.com/anudeep-bonagiri/cant-open), [second-take](https://github.com/KingClaszzz/second-take), [undodo](https://github.com/Akarshkushwaha/undodo) |
| What does the Box connector let a Sprite do? | Read and add: `GET /2.0/folders/0/items` answers 200. `DELETE` of a file or folder, `PUT /2.0/files/ID` (a shared link) and `POST /2.0/collaborations` answer 403. Attic only reads and adds | [tattle](https://github.com/Prashant-thakur77/tattle), `docs/evidence/box-limits.json` |
| Does the Box connector ever stop for a moment? | Its sign-in can lapse for up to a minute, and then it answers 401. Attic asks again 5 times, over half a minute | [tattle](https://github.com/Prashant-thakur77/tattle), `tattle/desk/store.py` |
| How does Box list a folder? | `GET /2.0/folders/ID/items?fields=id,type,name,sha1,size&limit=&offset=` gives `entries` and `total_count`. A page can hold fewer entries than the limit, so go on by the limit until `total_count` | [Box](https://developer.box.com/reference/get-folders-id-items), [tattle](https://github.com/Prashant-thakur77/tattle) |
| How does a download from Box arrive? | `GET /2.0/files/ID/content` answers 302 to another address, and the client follows it. Not known: whether the gateway follows it by itself. Both work for Attic | [Box](https://developer.box.com/reference/get-files-id-content), [tattle](https://github.com/Prashant-thakur77/tattle) |
| What does Box say when a name is taken? | 409, for a folder and for a file. Attic then uses another folder name | [tattle](https://github.com/Prashant-thakur77/tattle) |
| Can a schedule run a command on a Sprite and let it sleep again? | `automations create … --exec --after sleep_if_woken --timeout 45m`. One scheduled run on January 1, 2027 ended with exit 0 | [tattle](https://github.com/Prashant-thakur77/tattle), `docs/evidence/woke.json` |
| Does the Pinecone connector pass the Documents API on? | Yes, at `/indexes/NAME/namespaces/SPACE/documents/…` | [undodo](https://github.com/Akarshkushwaha/undodo), [krampus](https://github.com/mg-mg-mg/krampus) |

Decided: relatives have no Fly.io account, so the Family Sprite is public and a long random name in the link lets them in. Our own server checks it.
