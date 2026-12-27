# Fly.io notes

From the official docs, read December 24 to 27, 2026. **None of these commands has been run for this project yet.** Replace `my-org`.

## Needed first (the owner does this)

- A Fly.io account with a card added. Without a card, the $1 credit ends after 7 days.
- `fly` version 0.5.34 or later, then `fly auth login`.
- The Anthropic connector (required) and Deepgram connector, limited to the name prefix `attic-desk`, with "Allow all sprites" off.

Going over $5 in a month bills the whole month from the first cent. Check usage daily.

## Commands

```bash
fly sprites create -o my-org attic-desk  --label desk  --skip-console
fly sprites create -o my-org attic-bench --label bench --skip-console

# Bench service: internal only
fly sprites services register -o my-org -s attic-bench bench --port 8080 --restart always -- /bin/sh -c 'cd ~/attic && ATTIC_ROLE=bench bun src/main.ts'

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

1. Can a custom API connector point at `https://api.sprites.dev`?
2. With all outgoing traffic denied, can the Bench still answer the Desk?
3. How long does a restore take before the service answers again?
4. How do family members without a Fly.io account open a private link? If they can't, put the Family machine behind a long random link checked by our own server.
