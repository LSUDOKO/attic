import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Attempt } from "../src/repair/loop";
import { RepairStore } from "../src/repair/store";
import { DEFAULT_CONFIG } from "../src/types";
import { MAX_SPOKEN, type Voice, VoiceFailed, voiceFromEnv } from "../src/voice/deepgram";
import { reportFor } from "../src/voice/report";
import { type Site, startSite, visitorCookie } from "./site";

let site: Site | undefined;
afterEach(async () => {
  await site?.close();
  site = undefined;
});

const attempt = (number: number, more: Partial<Attempt>): Attempt => ({
  number, reason: "", decidedBy: "known-fix", change: null, before: { ...DEFAULT_CONFIG, command: "SHOP.EXE" }, proof: null, verdict: "dead", kept: false, tookMs: 1,
  evidence: { config: { ...DEFAULT_CONFIG, command: "SHOP.EXE" }, answers: [], folders: [], openedDos: false, screens: [], filesChanged: [], hung: false, exitCode: null, runtimeMs: 1 } as unknown as Attempt["evidence"], ...more,
});
const LOG = [
  attempt(1, { decidedBy: "start", kept: true }),
  attempt(2, { change: { kind: "set", field: "ems", value: true } }),
  attempt(3, { change: { kind: "makeFolder", path: "SHOP/DATA" }, verdict: "remembers", kept: true }),
];

function withRepair(isPublic: boolean) {
  const id = crypto.randomUUID();
  const store = new RepairStore(join(site!.root, "attic.sqlite"));
  store.start({ id, title: "Shop", story: "", isPublic });
  for (const each of LOG) store.addAttempt(id, each);
  store.finish(id, { verdict: "remembers", stopped: "remembers", lastWord: null, setup: { config: LOG[0]!.before, changes: [] } });
  store.close();
  return id;
}
const fake = (): Voice & { said: string[] } => {
  const said: string[] = [];
  return { said, listen: async (audio, type) => `${type}, ${audio.length} bytes`, speak: async (text) => (said.push(text), new Uint8Array([0xff, 0xfb, 1])) };
};

test("the spoken report says what the log says, and no more", () => {
  expect(reportFor({ title: "Shop", verdict: "remembers", stopped: "remembers" }, LOG)).toBe(
    "Shop. It works, and it remembers. Attic made 3 attempts, and rolled back 1. This is what it changed. Made the folder SHOP, DATA. Attic typed a random word, saved it, threw that computer away, and found the word again on a new one. It did this twice.",
  );
  const failed = reportFor({ title: "Shop", verdict: "dead", stopped: "nothing left to try" }, LOG.slice(0, 2));
  expect(failed).toContain("It still doesn't start.");
  expect(failed).toContain("It changed nothing.");
  expect(failed).not.toContain("random word");
  expect(reportFor({ title: "x".repeat(5_000), verdict: null, stopped: "failed" }, []).length).toBe(MAX_SPOKEN);
});

test("with Deepgram turned off, everything else works and the voice routes say so", async () => {
  expect(voiceFromEnv({})).toBeNull();
  site = await startSite();
  expect(await (await site.get("/api/settings")).json()).toMatchObject({ voice: false });
  const id = withRepair(true);
  expect((await site.get(`/api/repairs/${id}`)).status).toBe(200);
  expect((await site.get(`/api/repairs/${id}/report`)).status).toBe(404);
  expect((await fetch(`${site.url}/api/listen`, { method: "POST", headers: { ...site.asOwner, "content-type": "audio/webm" }, body: new Uint8Array(9) })).status).toBe(404);
  expect((await fetch(`${site.url}/api/shelf/hear-word`, { method: "POST", headers: { origin: site.url, cookie: await visitorCookie(site), "content-type": "audio/webm" }, body: new Uint8Array(9) })).status).toBe(404);
});

test("only the owner can have speech written down, and only real recordings", async () => {
  site = await startSite({}, { voice: fake() });
  const send = (headers: Record<string, string>, body = new Uint8Array(9)) => fetch(`${site!.url}/api/listen`, { method: "POST", headers, body });
  expect((await send({ origin: site.url, "content-type": "audio/webm" })).status).toBe(401);
  expect((await send({ ...site.asOwner, "content-type": "text/html" })).status).toBe(400);
  expect((await send({ ...site.asOwner, "content-type": "audio/webm" }, new Uint8Array(0))).status).toBe(400);
  expect(await (await send({ ...site.asOwner, "content-type": "audio/webm;codecs=opus" })).json()).toEqual({ text: "audio/webm;codecs=opus, 9 bytes" });
});

test("a visitor's spoken word comes back alone, and only a short recording from our own page is taken", async () => {
  const said: string[] = [];
  const words = "My secret is Mothilda, she said";
  site = await startSite({}, { voice: { ...fake(), listen: async (_, type) => (said.push(type), words) } });
  const me = { origin: site.url, cookie: await visitorCookie(site), "content-type": "audio/webm;codecs=opus" };
  const send = (headers: Record<string, string>, body: BodyInit = new Uint8Array(9)) => fetch(`${site!.url}/api/shelf/hear-word`, { method: "POST", headers, body });
  const { cookie: _, ...noCookie } = me;
  expect((await send({ ...me, origin: "https://evil.example" })).status).toBe(403);
  expect((await send(noCookie)).status).toBe(403);
  expect((await send({ ...me, "content-type": "text/html" })).status).toBe(400);
  expect((await send(me, new Uint8Array(0))).status).toBe(400);
  expect((await send(me, new Uint8Array(200 * 1024 + 1))).status).toBe(413);
  // Sent in pieces, a recording doesn't say how long it is.
  const pieces = new ReadableStream({ pull: (to) => to.enqueue(new Uint8Array(64 * 1024)) });
  expect((await send(me, pieces).catch(() => ({ status: 413 }))).status).toBe(413);
  expect(said).toEqual([]);

  expect(await (await send(me, new Uint8Array(200 * 1024))).json()).toEqual({ text: "MOTHILDA" });
  for (let i = 1; i < 10; i++) expect((await send(me)).status).toBe(200);
  expect((await send(me)).status).toBe(429);
  expect(said).toHaveLength(10);
  expect(site.failures).toEqual([]);
  // The owner's own route stays shut.
  expect((await fetch(`${site.url}/api/listen`, { method: "POST", headers: me, body: new Uint8Array(9) })).status).toBe(401);
});

test("200 words a day are heard for all visitors together, and a failure at Deepgram doesn't count", async () => {
  let isDown = true;
  const listen = async () => {
    if (isDown) throw new VoiceFailed("Deepgram answered 500");
    return "snow";
  };
  site = await startSite({ ATTIC_IP_HEADER: "x-from" }, { voice: { ...fake(), listen } });
  const cookie = await visitorCookie(site);
  const from = (who: number) => fetch(`${site!.url}/api/shelf/hear-word`, { method: "POST", headers: { origin: site!.url, cookie, "content-type": "audio/mp4", "x-from": `v${who}` }, body: new Uint8Array(9) }).then(({ status }) => status);
  expect(await from(999)).toBe(502);
  isDown = false;
  expect(new Set(await Promise.all(Array.from({ length: 200 }, (_, i) => from(Math.floor(i / 10)))))).toEqual(new Set([200]));
  expect(await from(500)).toBe(429);
});

test("a report is made once, however many people listen, and a private one stays private", async () => {
  const voice = fake();
  site = await startSite({}, { voice });
  const open = withRepair(true);
  const hidden = withRepair(false);
  const answers = await Promise.all(Array.from({ length: 8 }, () => site!.get(`/api/repairs/${open}/report`)));
  expect(answers.map(({ status }) => status)).toEqual(Array(8).fill(200));
  expect(answers[0]!.headers.get("content-type")).toBe("audio/mpeg");
  expect(voice.said).toHaveLength(1);
  // A browser asks for a part of the file, also the very first time.
  const first = await site.get(`/api/repairs/${withRepair(true)}/report`, { range: "bytes=0-" });
  expect((await first.bytes()).length).toBeGreaterThan(0);
  expect((await site.get(`/api/repairs/${hidden}/report`)).status).toBe(404);
  expect((await site.get(`/api/repairs/${hidden}/report`, site.asOwner)).status).toBe(200);
});

test("the requests carry the key only without a connector, and an error never repeats what was said", async () => {
  const seen: [string, RequestInit][] = [];
  const answer = (body: BodyInit, status = 200) => async (url: string, init: RequestInit) => (seen.push([url, init]), new Response(body, { status }));
  const heard = JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: " Dad's shop. " }] }] } });
  expect(await voiceFromEnv({ DEEPGRAM_API_KEY: "k" }, answer(heard))!.listen(new Uint8Array(1), "audio/webm")).toBe("Dad's shop.");
  await voiceFromEnv({ DEEPGRAM_API_KEY: "k", ATTIC_VOICE_URL: "http://sprite.internal/v1/gateway/deepgram/c1/" }, answer("mp3"))!.speak("Hello");
  expect(seen[0]![0]).toBe("https://api.deepgram.com/v1/listen?model=nova-3&smart_format=true&mip_opt_out=true");
  expect((seen[0]![1].headers as Record<string, string>).authorization).toBe("Token k");
  expect(seen[1]![0]).toStartWith("http://sprite.internal/v1/gateway/deepgram/c1/v1/speak?");
  expect((seen[1]![1].headers as Record<string, string>).authorization).toBeUndefined();
  expect(voiceFromEnv({ DEEPGRAM_API_KEY: "k" }, answer("Dad's shop", 400))!.speak("Dad's shop")).rejects.toThrow(/^Deepgram answered 400$/);
  // An answer that isn't JSON would otherwise be quoted in the error, and errors are logged.
  expect(voiceFromEnv({ DEEPGRAM_API_KEY: "k" }, async () => new Response("zebra"))!.listen(new Uint8Array(1), "audio/webm")).rejects.toThrow(/^Deepgram's answer could not be read$/);
  const gone = voiceFromEnv({ DEEPGRAM_API_KEY: "k" }, () => Promise.reject(new TypeError("no line")))!;
  expect(gone.speak("Dad's shop")).rejects.toThrow(VoiceFailed);
});
