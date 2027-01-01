import type { ProofPlan } from "../src/repair/proof";
import type { DiskFile } from "../src/types";

/** Our own test program, with one of the faults that real old programs have. */
const ledger = (fault: string) => ({
  program: `${fault}.COM`, author: "The Attic authors", year: "2026", licence: "GPL-2.0-only", source: "tests/programs/shop.asm in this repository",
  files: async (): Promise<DiskFile[]> => [{ path: `${fault}.COM`, contents: await Bun.file(new URL(`../tests/programs/${fault}.COM`, import.meta.url)).bytes() }],
  hint: "Press 1 to add a customer, 2 to list them. Then reload this page and list them again.",
  plan: {
    save: [{ type: "waitFor", text: "Choose:" }, { type: "text", text: "1" }, { type: "waitFor", text: "Customer name:" }, { type: "text", text: "{{TOKEN}}" }, { type: "key", key: "enter" }, { type: "waitFor", text: "Record saved" }],
    open: [{ type: "waitFor", text: "Choose:" }, { type: "text", text: "2" }, { type: "waitFor", text: "Records on file:" }],
    token: { letters: "any", length: 8 },
  } satisfies ProofPlan,
});
export const LEDGERS = [
  {
    ...ledger("FOLDER"), slug: "shop-ledger", title: "Shop Ledger",
    what: "A tiny list of customers. We wrote it to test Attic, and gave it a real old fault: it won't start without its data folder.",
  },
  {
    ...ledger("TOOFAST"), slug: "shop-ledger-too-fast", title: "Shop Ledger for slow computers",
    what: "The same list of customers with another real old fault: it measures the computer when it starts, and a fast one makes it divide by zero.",
  },
];
