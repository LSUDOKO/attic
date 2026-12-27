import { afterAll, beforeAll, expect, test } from "bun:test";
import { clerkFrom, clerkHost, clerkOwner } from "../src/server/clerk";
import { localOwner } from "../src/server/owner";
import { readSettings } from "../src/server/settings";
import { type Site, startSite } from "./site";

const URL_ = "https://attic.example";
const pair = () => crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const real = await pair();
const forged = await pair();
const pem = async (key: CryptoKey) =>
  `-----BEGIN PUBLIC KEY-----\\n${Buffer.from(await crypto.subtle.exportKey("spki", key)).toString("base64").match(/.{1,64}/g)!.join("\\n")}\\n-----END PUBLIC KEY-----`;

/** A session token like the ones Clerk makes, signed with a key of our own. */
async function token(claims: Record<string, unknown> = {}, key = real.privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const body = `${part({ alg: "RS256", typ: "JWT", kid: "ins_test", cat: "cl_B7d4PD111AAA" })}.${part({ sub: "user_owner", azp: URL_, iss: "https://clerk.attic.example", iat: now, nbf: now - 5, exp: now + 60, sid: "sess_1", ...claims })}`;
  return `${body}.${Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(body))).toString("base64url")}`;
}

const env = { CLERK_PUBLISHABLE_KEY: `pk_test_${btoa("clerk.attic.example$")}`, CLERK_JWT_PUBLIC_KEY: await pem(real.publicKey), ATTIC_OWNER_ID: "user_owner", ATTIC_URL: `${URL_}/` };
let site: Site;
beforeAll(async () => {
  site = await startSite(env, { isOwner: clerkOwner(clerkFrom(readSettings(env)).keys!) });
});
afterAll(() => site.close());
const signIn = (bearer?: string) => site.post("/api/session", {}, { origin: site.url, ...(bearer && { authorization: `Bearer ${bearer}` }) });

test("the owner signs in once, and the session then opens every owner route", async () => {
  const answer = await signIn(await token());
  expect(answer.status).toBe(200);
  const cookie = answer.headers.get("set-cookie")!;
  expect(cookie).toContain("HttpOnly");
  expect((await site.get("/api/owner", { cookie: cookie.split(";")[0]! })).status).toBe(200);
});

test("a stranger who is signed in is refused", async () => {
  const stranger = await token({ sub: "user_stranger" });
  expect((await signIn(stranger)).status).toBe(401);
  for (const [method, path] of [["GET", "/api/owner"], ["POST", "/api/disks"], ["POST", "/api/repairs"]] as const) {
    const answer = await fetch(site.url + path, { method, headers: { authorization: `Bearer ${stranger}`, origin: site.url } });
    expect(answer.status, path).toBe(401);
    expect(answer.headers.get("set-cookie")).toBeNull();
  }
});

test("nothing that looks like the owner's token is good enough", async () => {
  const now = Math.floor(Date.now() / 1000);
  const [head, , sign] = (await token({ sub: "user_stranger" })).split(".");
  const bad = {
    "no token": undefined,
    "signed with another key": await token({}, forged.privateKey),
    "too old": await token({ iat: now - 600, nbf: now - 600, exp: now - 300 }),
    "made for another website": await token({ azp: "https://elsewhere.example" }),
    "made for no website": await token({ azp: undefined }),
    "a changed name": `${head}.${(await token()).split(".")[1]}.${sign}`,
    "no signature": `${Buffer.from('{"alg":"none","typ":"JWT"}').toString("base64url")}.${(await token()).split(".")[1]}.`,
    "not a token": "hello",
  };
  for (const [why, bearer] of Object.entries(bad)) expect((await signIn(bearer)).status, why).toBe(401);
});

test("half a setup opens nothing, and says what is missing", async () => {
  const { keys, missing } = clerkFrom(readSettings({ ...env, ATTIC_OWNER_ID: "", ATTIC_URL: undefined }));
  expect(keys).toBeNull();
  expect(missing).toEqual(["ATTIC_OWNER_ID", "ATTIC_URL"]);
  const production = localOwner(readSettings({ NODE_ENV: "production", ATTIC_LOCAL_OWNER: "1" }));
  expect(await production(new Request("http://localhost/"), "127.0.0.1")).toBe(false);
});

test("Clerk's address comes from the key", () => {
  expect(clerkHost(env.CLERK_PUBLISHABLE_KEY)).toBe("clerk.attic.example");
  expect(() => clerkHost("pk_test_bm9wZQ")).toThrow();
});
