import { afterEach, expect, test } from "bun:test";
import { DosMachine } from "../src/engine/dos";

let machine: DosMachine | undefined;
afterEach(async () => {
  await machine?.stop();
  machine = undefined;
});

test("DOS runs in Bun: read the screen, type a record, save it and read it back", async () => {
  const note = "Kept by Dad since 1994";
  machine = await DosMachine.start([{ path: "NOTE.TXT", contents: new TextEncoder().encode(note) }]);

  await machine.type("type note.txt");
  await machine.enter();
  expect(await machine.waitForText(note)).toContain(note);

  await machine.type('echo Invoice #1042: "Paid" > REC.TXT');
  await machine.enter();
  await machine.type("type rec.txt");
  await machine.enter();
  await machine.waitForText('\nInvoice #1042: "Paid"');

  const saved = new TextDecoder().decode(await machine.readFile("REC.TXT"));
  expect(saved.trim()).toBe('Invoice #1042: "Paid"');
}, 25_000);
