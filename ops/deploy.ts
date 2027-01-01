import { $ } from "bun";
import { type SpritesApi, SpriteFailed, spritesApi } from "../src/workshop/sprites-api";

/**
 * Puts Attic on Fly.io, or puts a newer version there: `ATTIC_SPRITES_TOKEN=... bun ops/deploy.ts`
 * Makes the public Desk and the hidden Bench. A Family Sprite is made by Attic itself after a repair.
 * Safe to run again. It never touches what is saved on the Desk. Written from Fly.io's documents, see docs/SPRITES.md.
 */
export const DESK = "attic-desk";
export const BENCH = "attic-bench";
const BUN_VERSION = "1.4.4";
const BUN = "~/.bun/bin/bun";
const LEDGERS = ["shop-ledger", "shop-ledger-too-fast"];
const SHOWN = ["mined", "tde", "bwbasic", "eliza", "foxcalc", "sudoku86", "vitetris"];
/** Only a model can work out how these save, so they wait for one. */
const FOR_A_MODEL = ["doszip", "fed"];

/** The only settings that go to a Sprite. All are public values or limits. Keys stay in connectors. */
const PUBLIC = ["ATTIC_MODEL", "ATTIC_IP_HEADER", "ATTIC_VISITS_PER_DAY", "ATTIC_MACHINES", "ATTIC_MEMORY_PRIVATE", "ATTIC_BOX_FOLDER", "CLERK_PUBLISHABLE_KEY", "CLERK_JWT_PUBLIC_KEY", "ATTIC_OWNER_ID", "SENTRY_DSN"];
const GATEWAY = "http://sprite.internal/v1/gateway";
/** Fly.io's proxy writes this one itself, over anything a visitor sends. See docs/SPRITES.md. */
const VISITOR = "fly-client-ip";

export type DeployOptions = {
  sprites: SpritesApi;
  /** The program as a .tar.gz, without anything that Git ignores. */
  code: Uint8Array<ArrayBuffer>;
  env: Record<string, string | undefined>;
  say?: (line: string) => void;
  visit?: (url: string) => Promise<Response>;
  pollMs?: number;
  readyMs?: number;
};

export async function deploy({ sprites, code, env, say = console.log, visit = fetch, pollMs = 2_000, readyMs = 120_000 }: DeployOptions): Promise<{ url: string }> {
  /** Runs one command there as the normal user, and fails when it fails. */
  async function run(sprite: string, command: string): Promise<string> {
    const { exit_status: status, stdout = "", stderr = "" } = await sprites("POST", `${sprite}/exec`, { command, stream: false, timeout_ms: 600_000 });
    if (status !== 0) throw new Error(`A command on ${sprite} failed (${status}): ${`${stdout}\n${stderr}`.trim().slice(-600)}`);
    return stdout;
  }

  async function ready(sprite: string, service: string) {
    for (const end = performance.now() + readyMs; ; await Bun.sleep(pollMs)) {
      // It may be restarting, so no answer is not a failure yet.
      const state = await sprites("GET", `${sprite}/services/${service}`).catch(() => null);
      if (state?.data?.runtime?.ready) return;
      if (performance.now() > end) throw new Error(`${service} on ${sprite} didn't start. Look at its log: fly sprites services logs`);
    }
  }

  async function make(name: string, label: string) {
    const there = await sprites("GET", name).catch((error) => {
      if (error instanceof SpriteFailed && error.status === 404) return null;
      throw error;
    });
    if (there && !there.labels?.includes(label)) throw new Error(`A Sprite called ${name} already exists, and it isn't Attic's. Nothing was changed.`);
    if (!there) await sprites("POST", "/sprites", { name, labels: [label] });
    say(`${name}: ${there ? "already there" : "made"}`);
  }

  async function install(name: string) {
    await sprites("PUT", `${name}/fs/write?path=/tmp/attic.tgz`, code);
    await run(name, [
      "set -e",
      `[ "$(${BUN} --version 2>/dev/null)" = ${BUN_VERSION} ] || { curl -fsSL https://bun.sh/install -o /tmp/bun.sh && bash /tmp/bun.sh bun-v${BUN_VERSION}; }`,
      "rm -rf ~/attic.new && mkdir -p ~/attic.new ~/attic-data && tar xzf /tmp/attic.tgz -C ~/attic.new",
      `cd ~/attic.new && ${BUN} install --frozen-lockfile --production`,
      "cd ~ && rm -rf attic.old && { [ ! -d attic ] || mv attic attic.old; } && mv attic.new attic",
    ].join("\n"));
    say(`${name}: Attic is installed`);
  }

  /** Changing the definition starts it again, with the new code. */
  async function serve(sprite: string, service: string, settings: Record<string, string>) {
    await sprites("PUT", `${sprite}/services/${service}`, {
      endpoint: { port: 8080, protocol: "http" }, restart: "always",
      process: { shell: `cd ~/attic && export ATTIC_DATA="$HOME/attic-data" && exec ${BUN} src/main.ts`, env: { NODE_ENV: "production", PORT: "8080", ...settings } },
    });
    await sprites("POST", `${sprite}/services/${service}/restart`);
    await ready(sprite, service);
    say(`${sprite}: ${service} is running`);
  }

  const limits = [[DESK, env.ATTIC_DESK_CENTS], [BENCH, env.ATTIC_BENCH_CENTS]].map(([name, cents]) => [name!, cents?.trim()] as const);
  for (const [name, cents] of limits) if (cents && !/^[1-9]\d{0,7}$/.test(cents)) throw new Error(`The spending limit of ${name} must be a whole number of cents.`);

  await make(DESK, "desk");
  await make(BENCH, "bench");
  // Before anything costs money. Fly.io stops a Sprite that reaches its limit for the month.
  for (const [name, cents] of limits) {
    if (!cents) continue;
    await sprites("PUT", name, { spend_limit: { amount_cents: Number(cents) } });
    say(`${name}: stops at $${(Number(cents) / 100).toFixed(2)} a month`);
  }

  // The Bench needs the internet to install, and never again.
  const unless404 = (error: unknown) => {
    if (!(error instanceof SpriteFailed && error.status === 404)) throw error;
  };
  // A service can't be stopped on a Sprite that sleeps, and a command wakes it.
  await run(BENCH, "true");
  // An old program must not be running while the door is open.
  await sprites("POST", `${BENCH}/services/bench/stop`).catch(unless404);
  await sprites("DELETE", `${BENCH}/policy/network`).catch(unless404);
  await install(BENCH);
  await sprites("POST", `${BENCH}/policy/network`, { rules: [{ domain: "*", action: "deny" }] });
  await serve(BENCH, "bench", { ATTIC_ROLE: "bench" });
  // Checked for real, not only asked for.
  await run(BENCH, "curl --version >/dev/null && ! curl -sS -m 10 -o /dev/null https://example.com");
  say(`${BENCH}: can't reach the internet`);
  // The Desk may call the Bench's own service, save it and take it back. Nothing else, and there is no token on any Sprite.
  for (const [id, service_name] of [["desk-to-bench", "bench"], ["desk-to-bench-checkpoint", "sprite.checkpoint"], ["desk-to-bench-restore", "sprite.restore"]]) {
    await sprites("POST", "/service-grants", { id, service_name, source: { labels_all: ["desk"] }, target: { labels_all: ["bench"] } }).catch((error) => {
      if (!(error instanceof SpriteFailed && error.status === 409)) throw error;
    });
  }

  const { connections } = (await sprites("GET", "/oauth/connections")) as { connections: { id: string; provider: string }[] };
  const address = (provider: string) => {
    const found = connections.find((each) => each.provider === provider);
    return found && `${GATEWAY}/${provider}/${found.id}`;
  };
  // With an API key it is called one thing, and linked to your Claude organization another.
  const model = address("anthropic") ?? address("claude");
  const voice = address("deepgram");
  const memory = address("pinecone");
  const box = address("box");

  await install(DESK);
  if (memory) {
    const made = await run(DESK, `cd ~/attic && ATTIC_PINECONE_URL="${memory}" ${BUN} ops/make-memory.ts`).then((text) => text.trim().split("\n").at(-1)!, () => "the repair memory could not be made, so repairs start without it");
    say(`${DESK}: ${made}`);
  }
  const shelf = await run(DESK, "ls ~/attic-data/shelf 2>/dev/null || true");
  if (!shelf.trim()) {
    say(`${DESK}: repairing the programs for the shelf. This takes some minutes.`);
    // One at a time, because one command may take ten minutes at most.
    const asks = model && env.ATTIC_MODEL?.trim() ? ` ATTIC_MODEL='${env.ATTIC_MODEL.trim().replaceAll("'", "")}' ATTIC_MODEL_URL="${model}"` : "";
    for (const name of [...SHOWN, ...(asks ? FOR_A_MODEL : []), ...LEDGERS]) {
      const seeded = `cd ~/attic && export ATTIC_DATA="$HOME/attic-data"${memory ? ` ATTIC_PINECONE_URL="${memory}"` : ""}${asks} && ${LEDGERS.includes(name) ? "" : `${BUN} corpus/download.ts ${name} && `}${BUN} ops/seed-shelf.ts ${name}`;
      // One program less is no reason to have no site.
      say(await run(DESK, seeded).then((text) => text.trim().split("\n").at(-1)!, () => `${name}: could not be added`));
    }
    // The model worked out how this one saves. Now without a model, to see what the memory is worth.
    if (memory && asks) {
      const again = `cd ~/attic && ATTIC_DATA="$HOME/attic-data" ATTIC_PINECONE_URL="${memory}" ${BUN} ops/seed-shelf.ts --from-memory fed`;
      say(await run(DESK, again).then((text) => `Again, with only the memory: ${text.trim().split("\n").at(-1)!}`, () => "fed: could not be mended again from the memory"));
    }
  }
  const { url } = await sprites("GET", DESK);
  if (typeof url !== "string" || !url.startsWith("https://")) throw new Error(`${DESK} has no address.`);
  const site = (env.ATTIC_URL?.trim() || url).replace(/\/+$/, "");
  await serve(DESK, "http", {
    ...Object.fromEntries(PUBLIC.flatMap((name) => (env[name]?.trim() ? [[name, env[name]!.trim()]] : []))),
    ATTIC_ROLE: "desk", ATTIC_URL: site, ATTIC_IP_HEADER: env.ATTIC_IP_HEADER?.trim() || VISITOR,
    ATTIC_BENCH_SPRITE: BENCH, ATTIC_BENCH_URL: `http://bench--${BENCH}.sprite.internal`,
    ...(model && { ATTIC_MODEL_URL: model }), ...(voice && { ATTIC_VOICE_URL: voice }),
    ...(memory && { ATTIC_PINECONE_URL: memory }), ...(box && { ATTIC_BOX_URL: box }),
  });
  await run(DESK, `curl -fsS -m 30 http://bench--${BENCH}.sprite.internal/bench/boot`);
  say(`${DESK}: can reach the Bench`);
  await sprites("PUT", DESK, { url_settings: { auth: "public" } });

  if (box) {
    // The command gets none of the service's settings. Without a timeout Fly.io stops it after 5 minutes, and a round may take 30.
    const round = `cd ~/attic && ATTIC_DATA="$HOME/attic-data" PORT=8080 ${BUN} ops/box-round.ts`;
    await sprites("PUT", `${DESK}/automations/box-round`, {
      when: { type: "cron", expression: "0 2 * * *", timezone: "UTC" }, enabled: true,
      action: { type: "exec", argv: ["/bin/sh", "-c", round], after: "sleep_if_woken", timeout: 45 * 60 },
    }).then(() => say(`${DESK}: looks for new disks in Box every night`), () => say(`${DESK}: could not set the nightly Box round. docs/SPRITES.md has the command.`));
  }

  const health = await visit(`${url.replace(/\/+$/, "")}/api/health`);
  if (!health.ok) throw new Error(`The site answered ${health.status}.`);
  say(`Open: ${url}`);
  const without = [
    !model && "a connector for Anthropic", !env.ATTIC_MODEL?.trim() && "ATTIC_MODEL", !voice && "a connector for Deepgram", !memory && "a connector for Pinecone", !box && "a connector for Box", !env.CLERK_PUBLISHABLE_KEY?.trim() && "Clerk", !env.SENTRY_DSN?.trim() && "Sentry",
  ].filter(Boolean);
  if (without.length > 0) say(`Still without: ${without.join("; ")}.`);
  return { url };
}

if (import.meta.main) {
  // It takes no options. Without this, asking for --help would put a new version online.
  if (process.argv.length > 2) { console.log("ATTIC_SPRITES_TOKEN=... bun ops/deploy.ts   Takes no options. See docs/SPRITES.md."); process.exit(1); }
  const token = process.env.ATTIC_SPRITES_TOKEN?.trim();
  if (!token) throw new Error("Set ATTIC_SPRITES_TOKEN first. Make one at fly.io/dashboard/ORG/sprites/tokens.");
  if ((await $`git status --porcelain`.text()).trim()) console.log("Changes that aren't committed are left out.");
  const code = new Uint8Array(await $`git archive --format=tar.gz HEAD -- . ${":!docs/screenshots"} ${":!video"} ${":!e2e"}`.arrayBuffer());
  await deploy({ sprites: spritesApi({ api: "https://api.sprites.dev", token, startMs: 660_000 }), code, env: process.env });
}
