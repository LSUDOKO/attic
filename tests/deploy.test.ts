import { expect, test } from "bun:test";
import { BENCH, DESK, deploy } from "../ops/deploy";
import { spritesApi } from "../src/workshop/sprites-api";

const TOKEN = "org-token-that-must-stay-home";
const PRIVATE = { ANTHROPIC_API_KEY: "model-key", DEEPGRAM_API_KEY: "voice-key", ATTIC_SPRITES_TOKEN: TOKEN, ATTIC_LOCAL_OWNER: "1" };

/** A stand-in for Fly.io that answers in the shapes of its published description. */
function fly({ sprites = {} as Record<string, { labels: string[] }>, shelf = "", offline = true, providers = ["anthropic"] } = {}) {
  const calls: { route: string; body: any; text: string }[] = [];
  const send = async (url: string, init: RequestInit): Promise<Response> => {
    const { pathname } = new URL(url);
    const route = `${init.method} ${pathname}`;
    const text = typeof init.body === "string" ? init.body : "";
    const body = text ? JSON.parse(text) : null;
    calls.push({ route, body, text });
    const name = pathname.split("/")[3]!;
    if (route === "POST /v1/sprites") return (sprites[body.name] = { labels: body.labels }, Response.json({}, { status: 201 }));
    if (route === `GET /v1/sprites/${name}`) return sprites[name] ? Response.json({ name, ...sprites[name], url: `https://${name}-b35zb.sprites.app/` }) : Response.json({ code: "not_found" }, { status: 404 });
    if (route.startsWith("GET /v1/sprites/")) return Response.json({ data: { runtime: { ready: true } } });
    if (route === "GET /v1/oauth/connections") return Response.json({ connections: providers.map((provider) => ({ id: provider === "anthropic" ? "c-model" : `c-${provider}`, provider })) });
    if (route.endsWith("/exec")) {
      const failed = body.command.includes("! curl") && !offline;
      return new Response(`${JSON.stringify({ type: "exec", exit_status: failed ? 1 : 0, stdout: body.command.startsWith("ls") ? shelf : "ok", stderr: "" })}\n`, { headers: { "content-type": "application/x-ndjson" } });
    }
    // As the real one answered on January 1, 2027: 200, and the failure inside the list.
    if (route.endsWith("/services/bench/stop") && !calls.some((call) => call.route === `POST /v1/sprites/${BENCH}/exec`)) return new Response(`${JSON.stringify({ type: "error", code: "sprite_not_running" })}\n`, { headers: { "content-type": "application/x-ndjson" } });
    if (route.endsWith("/services/bench/stop") && !shelf) return new Response(`${JSON.stringify({ type: "error", code: "service_not_found" })}\n`, { headers: { "content-type": "application/x-ndjson" } });
    return init.method === "DELETE" ? new Response(null, { status: 204 }) : Response.json({});
  };
  const said: string[] = [];
  return {
    calls, said,
    start: (env: Record<string, string> = {}) => deploy({
      sprites: spritesApi({ api: "https://api.sprites.dev", token: TOKEN, send, pollMs: 1 }), code: new Uint8Array([1, 2]), env: { ...PRIVATE, ...env },
      say: (line) => said.push(line), visit: async () => Response.json({ ok: true }), pollMs: 1, readyMs: 50,
    }),
    at: (route: string) => calls.findIndex((call) => call.route === route),
    find: (route: string) => calls.findLast((call) => call.route === route)!,
  };
}

test("only the Desk is public, and only the Desk can reach the Bench", async () => {
  const cloud = fly();
  expect(await cloud.start({ ATTIC_MODEL: "a-model" })).toEqual({ url: `https://${DESK}-b35zb.sprites.app/` });
  expect(cloud.calls.filter(({ text }) => text.includes('"public"')).map(({ route }) => route)).toEqual([`PUT /v1/sprites/${DESK}`]);
  const grants = cloud.calls.filter(({ route }) => route === "POST /v1/service-grants").map(({ body }) => body);
  expect(grants.map((grant) => grant.service_name)).toEqual(["bench", "sprite.checkpoint", "sprite.restore"]);
  for (const grant of grants) expect(grant).toMatchObject({ source: { labels_all: ["desk"] }, target: { labels_all: ["bench"] } });
  expect(cloud.find(`PUT /v1/sprites/${DESK}/services/http`).body.process.env).toEqual({
    NODE_ENV: "production", PORT: "8080", ATTIC_ROLE: "desk", ATTIC_IP_HEADER: "fly-client-ip", ATTIC_MODEL: "a-model", ATTIC_URL: `https://${DESK}-b35zb.sprites.app`,
    ATTIC_BENCH_SPRITE: BENCH, ATTIC_BENCH_URL: `http://bench--${BENCH}.sprite.internal`,
    ATTIC_MODEL_URL: "http://sprite.internal/v1/gateway/anthropic/c-model",
  });
});

test("each connector's address goes to the Desk only, and the shelf is repaired with the memory", async () => {
  const cloud = fly({ providers: ["deepgram", "pinecone", "box"] });
  await cloud.start({ ATTIC_MEMORY_PRIVATE: "1" });
  const gateway = "http://sprite.internal/v1/gateway";
  expect(cloud.find(`PUT /v1/sprites/${DESK}/services/http`).body.process.env).toMatchObject({
    ATTIC_VOICE_URL: `${gateway}/deepgram/c-deepgram`, ATTIC_PINECONE_URL: `${gateway}/pinecone/c-pinecone`, ATTIC_BOX_URL: `${gateway}/box/c-box`, ATTIC_MEMORY_PRIVATE: "1",
  });
  const bench = cloud.calls.filter(({ route }) => route.includes(BENCH));
  expect(bench.some(({ text }) => /PINECONE|ATTIC_BOX/.test(text))).toBe(false);
  const seeds = cloud.calls.filter(({ text }) => text.includes("seed-shelf"));
  expect(seeds.length).toBeGreaterThan(0);
  expect(seeds.every(({ body }) => body.command.includes(`ATTIC_PINECONE_URL="${gateway}/pinecone/c-pinecone"`))).toBe(true);
  expect(cloud.said.at(-1)).not.toMatch(/Pinecone|Box/);
  const without = fly();
  await without.start();
  expect(without.said.at(-1)).toContain("a connector for Pinecone; a connector for Box");
  expect(without.calls.some(({ text }) => /PINECONE|ATTIC_BOX/.test(text))).toBe(false);
});

test("the Bench loses the internet before it runs anything", async () => {
  const cloud = fly();
  await cloud.start();
  expect(cloud.find(`POST /v1/sprites/${BENCH}/policy/network`).body).toEqual({ rules: [{ domain: "*", action: "deny" }] });
  expect(cloud.at(`POST /v1/sprites/${BENCH}/services/bench/stop`)).toBeLessThan(cloud.at(`DELETE /v1/sprites/${BENCH}/policy/network`));
  expect(cloud.at(`POST /v1/sprites/${BENCH}/policy/network`)).toBeLessThan(cloud.at(`PUT /v1/sprites/${BENCH}/services/bench`));
  await expect(fly({ offline: false }).start()).rejects.toThrow(BENCH);
});

test("with a model the shelf gets two more programs, and the model's address but no key", async () => {
  const seeds = async (env: Record<string, string>) => {
    const cloud = fly();
    await cloud.start(env);
    return cloud.calls.filter(({ text }) => text.includes("seed-shelf.ts")).map(({ body }) => body.command as string);
  };
  const [without, withModel] = [await seeds({}), await seeds({ ATTIC_MODEL: "a-model" })];
  expect(without.join()).not.toContain("ATTIC_MODEL");
  expect(withModel).toHaveLength(without.length + 2);
  for (const command of withModel) expect(command).toContain(`ATTIC_MODEL='a-model' ATTIC_MODEL_URL="http://sprite.internal/v1/gateway/anthropic/c-model"`);
});

test("no key reaches a Sprite", async () => {
  const cloud = fly();
  await cloud.start();
  for (const { text } of cloud.calls) {
    for (const secret of Object.values(PRIVATE).filter((value) => value !== "1")) expect(text).not.toContain(secret);
    expect(text).not.toContain("ATTIC_LOCAL_OWNER");
  }
});

test("a second time, the shelf and the Sprites stay as they are", async () => {
  const cloud = fly({ sprites: { [DESK]: { labels: ["desk"] }, [BENCH]: { labels: ["bench"] } }, shelf: "shop-ledger\n" });
  await cloud.start();
  expect(cloud.at("POST /v1/sprites")).toBe(-1);
  expect(cloud.calls.some(({ text }) => text.includes("seed-shelf"))).toBe(false);
});

test("somebody else's Sprite with the same name is left alone", async () => {
  const cloud = fly({ sprites: { [DESK]: { labels: ["shop"] } } });
  await expect(cloud.start()).rejects.toThrow("isn't Attic's");
  expect(cloud.calls.every(({ route }) => route.startsWith("GET"))).toBe(true);
});

test("a spending limit is set before anything is installed, and a wrong one stops everything", async () => {
  const cloud = fly();
  await cloud.start({ ATTIC_DESK_CENTS: "60", ATTIC_BENCH_CENTS: "30" });
  const limits = cloud.calls.filter(({ body }) => body?.spend_limit);
  expect(limits.map(({ route, body }) => [route, body])).toEqual([
    [`PUT /v1/sprites/${DESK}`, { spend_limit: { amount_cents: 60 } }], [`PUT /v1/sprites/${BENCH}`, { spend_limit: { amount_cents: 30 } }],
  ]);
  expect(cloud.calls.indexOf(limits.at(-1)!)).toBeLessThan(cloud.calls.findIndex(({ route }) => route.endsWith("/exec")));

  const other = fly();
  expect(other.start({ ATTIC_DESK_CENTS: "0.60" })).rejects.toThrow("whole number of cents");
  expect(other.calls).toEqual([]);
});

test("a linked Claude organization works like a connector with a key", async () => {
  const cloud = fly({ providers: ["claude"] });
  await cloud.start({ ATTIC_MODEL: "a-model" });
  expect(cloud.find(`PUT /v1/sprites/${DESK}/services/http`).body.process.env.ATTIC_MODEL_URL).toBe("http://sprite.internal/v1/gateway/claude/c-claude");
});

test("with Box connected, a round starts by itself every night", async () => {
  const cloud = fly({ providers: ["box"] });
  await cloud.start();
  const { when, action, enabled } = cloud.find(`PUT /v1/sprites/${DESK}/automations/box-round`).body;
  expect({ when, enabled, after: action.after, timeout: action.timeout }).toEqual({ when: { type: "cron", expression: "0 2 * * *", timezone: "UTC" }, enabled: true, after: "sleep_if_woken", timeout: 2700 });
  expect(action.argv.at(-1)).toContain("ops/box-round.ts");
  const without = fly();
  await without.start();
  expect(without.calls.some(({ route }) => route.includes("/automations/"))).toBe(false);
});

test("the memory is made before the shelf fills it, and then tried without the model", async () => {
  const cloud = fly({ providers: ["anthropic", "pinecone"] });
  await cloud.start({ ATTIC_MODEL: "a-model" });
  const commands = cloud.calls.filter(({ route }) => route.endsWith("/exec")).map(({ body }) => body.command as string);
  const first = (part: string) => commands.findIndex((command) => command.includes(part));
  expect(first("make-memory.ts")).toBeGreaterThan(-1);
  expect(first("make-memory.ts")).toBeLessThan(first("seed-shelf.ts"));
  const again = commands.find((command) => command.includes("--from-memory fed"))!;
  expect(again).toContain("ATTIC_PINECONE_URL");
  expect(again).not.toContain("ATTIC_MODEL");
  const without = fly({ providers: ["pinecone"] });
  await without.start();
  expect(without.calls.some(({ text }) => text.includes("--from-memory"))).toBe(false);
});
