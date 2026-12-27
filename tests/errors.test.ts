import { afterAll, expect, test } from "bun:test";
import { addBreadcrumb, close, createTransport, setContext, setTag, setUser } from "@sentry/bun";
import { onlyWhereItBroke } from "../src/privacy";
import { lastReports, startErrorReports } from "../src/server/errors";
import { startReports } from "../src/web/errors";

const SECRETS = ["Invoice for Mrs Rao", "LEDGER.DAT", "SHOP", "rao@example.com", "203.0.113.9", "secret-family-link"];
const sent: string[] = [];
const report = startErrorReports("https://key@errors.example/1", "desk", {
  transport: (options) => createTransport(options, async ({ body }) => (sent.push(typeof body === "string" ? body : new TextDecoder().decode(body)), {})),
});
afterAll(() => close());

class DiskFailed extends Error {
  override name = "DiskFailed";
  constructor(message: string, readonly file: string) {
    super(message, { cause: new Error("rao@example.com") });
  }
}

test("a report says what kind of error it was and where, and nothing that was on the disk or the screen", async () => {
  setUser({ email: "rao@example.com", ip_address: "203.0.113.9" });
  setTag("program", "SHOP");
  setContext("screen", { text: "Invoice for Mrs Rao" });
  addBreadcrumb({ message: "opened /family/secret-family-link" });
  const error = new DiskFailed("Can't write C:\\SHOP\\LEDGER.DAT: Invoice for Mrs Rao <rao@example.com>", "LEDGER.DAT");
  report(error);
  report("a thrown string with rao@example.com");
  await lastReports();

  const all = sent.join("\n");
  expect(sent).toHaveLength(2);
  expect(all).toContain('"type":"DiskFailed"');
  expect(all).toContain("errors.test.ts");
  for (const secret of SECRETS) expect(all).not.toContain(secret);
});

test("a field that nobody thought of is dropped, and a name made of someone's words too", () => {
  const event = {
    event_id: "1", request: { url: "https://attic.example/family/secret-family-link" }, somethingNew: "LEDGER.DAT", message: "Invoice for Mrs Rao",
    exception: { values: [{ type: "Invoice for Mrs Rao", value: "LEDGER.DAT", mechanism: { data: "SHOP" }, stacktrace: { frames: [{ filename: "https://attic.example/chunk.js?rao@example.com", function: "rao@example.com", vars: { SHOP: 1 }, context_line: "LEDGER.DAT" }] } }] },
  };
  const text = JSON.stringify(onlyWhereItBroke(event));
  for (const secret of SECRETS) expect(text).not.toContain(secret);
  expect(text).toContain("chunk.js");
});

test("a report from the page also tells Sentry not to write down the visitor's address", async () => {
  const fromPage: string[] = [];
  const client = startReports("https://key@errors.example/1", (options) => createTransport(options, async ({ body }) => (fromPage.push(String(body)), {})));
  client.captureException(new RangeError("Invoice for Mrs Rao in LEDGER.DAT"));
  await client.flush(1_000);
  expect(fromPage).toHaveLength(1);
  expect(fromPage[0]).toContain('"infer_ip":"never"');
  for (const secret of SECRETS) expect(fromPage[0]).not.toContain(secret);
});

test("without an address nothing is sent", () => {
  expect(() => startErrorReports(undefined, "desk")(new Error("x"))).not.toThrow();
});
