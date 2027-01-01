import { join } from "node:path";
import { ROUND_KEY_FILE, ROUND_KEY_HEADER } from "../src/server/app";
import { readSettings } from "../src/server/settings";

/**
 * Starts one Box round and waits for it: `bun ops/box-round.ts`. For a schedule on the Desk, where nobody is signed in.
 * It only asks the Attic that is running on this same computer. That one does the work, so there is never a second
 * program writing to the log or using the Bench. It prints numbers and no names.
 */
const { ATTIC_DATA, PORT } = readSettings(process.env);
const base = `http://127.0.0.1:${PORT}`;
// A Sprite that just woke up needs a moment before Attic answers.
const WAKE_TRIES = 30;

async function ask(): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const key = await Bun.file(join(ATTIC_DATA, ROUND_KEY_FILE)).text().catch(() => "");
    const answer = await fetch(`${base}/api/box/round`, { method: "POST", headers: { origin: base, [ROUND_KEY_HEADER]: key } }).catch(() => null);
    if (answer) return answer;
    if (attempt === WAKE_TRIES) throw new Error("Attic isn't running here.");
    await Bun.sleep(1_000);
  }
}

try {
  const answer = await ask();
  const { done, error } = (await answer.json()) as { done?: { tookMs: number; waiting: number; problem: string | null; privateDisks: number; disks: { verdict: string | null }[] }; error?: string };
  if (!done) throw new Error(error ?? "The round broke. Attic has written down why.");
  const verdicts = done.disks.map(({ verdict }) => verdict ?? "not finished");
  console.log(`Box round: ${done.disks.length + done.privateDisks} looked at in ${Math.round(done.tookMs / 1000)} s. Free programs: ${verdicts.join(", ") || "none"}. Private disks: ${done.privateDisks}. Left for the next round: ${done.waiting}.`);
  if (done.problem) throw new Error(done.problem);
} catch (error) {
  console.error(error instanceof Error ? error.message : "The round broke.");
  process.exit(1);
}
