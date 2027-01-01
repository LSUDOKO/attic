import { expect, test } from "bun:test";
import { buildPage } from "../src/server/page";
import { startSite } from "./site";

test("text goes out packed to a browser that takes it, and says the same as without", async () => {
  const site = await startSite({}, { page: await buildPage() });
  const both = async (path: string) => {
    const [plain, packed] = await Promise.all(["identity", "gzip"].map((how) => fetch(site.url + path, { headers: { "accept-encoding": how }, decompress: false })));
    expect(plain!.headers.get("content-encoding")).toBeNull();
    const [whole, small] = [await plain!.bytes(), await packed!.bytes()];
    return { type: packed!.headers.get("content-type"), encoding: packed!.headers.get("content-encoding"), whole, small };
  };
  const html = new TextDecoder().decode((await both("/")).whole);
  const script = html.match(/src="(\/[^"]+\.js)"/)![1]!;
  for (const path of ["/", "/shelf", script, "/api/settings"]) {
    const { encoding, whole, small } = await both(path);
    expect(encoding, path).toBe("gzip");
    expect(Buffer.from(Bun.gunzipSync(small)).equals(Buffer.from(whole)), path).toBe(true);
  }
  const code = await both(script);
  expect(code.small.length).toBeLessThan(code.whole.length / 2.5);
  // A picture is packed already, and a page that isn't there stays not there.
  expect((await both("/share.jpg")).encoding).toBeNull();
  expect((await site.get("/nothing.js")).status).toBe(404);
  await site.stop();
}, 30_000);
