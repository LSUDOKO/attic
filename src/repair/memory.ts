import { z } from "zod";
import { PROGRAMS } from "../../corpus/index";
import { Change } from "../types";
import type { Attempt } from "./loop";
import { ProofPlan } from "./proof";

/** A failure as another repair could meet it again: what kind of program it was, and what its last screen said. */
export type Lesson = { failure: string; change: Change };
/** A way to save that was proved, with the screen that the program starts on. `title` is only ever the name of a free program on our list. */
export type WayToSave = { screen: string; plan: ProofPlan; title: string | null };
/** What earlier repairs learned. Attic works the same without it. */
export type Memory = {
  /** Changes that were kept after a similar failure, best first. They are only suggestions. Null when it could not be asked. */
  recall(failure: string, signal: AbortSignal): Promise<Change[] | null>;
  /** How a program that starts on a screen like this one saved its work. Only a suggestion too: it still has to be proved. */
  recallWay(screen: string, signal: AbortSignal): Promise<Omit<WayToSave, "screen"> | null>;
  /** Never fails. A lesson that can't be written down is lost, and the repair is not. */
  learn(lessons: Lesson[], way?: WayToSave | null): Promise<void>;
  /** The owner allows screens of private repairs to leave this computer. */
  allowsPrivate: boolean;
};

/** Each one costs an attempt when it is wrong, so a bad record can't use them all up. */
const MOST = 3;
const TIMEOUT_MS = 10_000;
// A question to Pinecone may be 10,000 bytes at most.
const MAX_FAILURE = 2_000;
const INDEX = "attic-memory";
const VERSION = { "x-pinecone-api-version": "2026-10" };
// Pinecone's Documents API, behind the connector's /indexes/NAME. See docs/SPRITES.md.
const documentsIn = (namespace: "repairs" | "ways") => `/indexes/${INDEX}/namespaces/${namespace}/documents`;
const Matches = z.object({ matches: z.array(z.record(z.string(), z.unknown())) });
type Send = (url: string, init: RequestInit) => Promise<Response>;
const connectorIn = (env: Record<string, string | undefined>) => env.ATTIC_PINECONE_URL?.trim().replace(/\/+$/, "") || null;

export class MemoryFailed extends Error {}

/** Through a Sprite's connector, which holds the key. Null when none is set. */
export function memoryFromEnv(env: Record<string, string | undefined>, send: Send = fetch, onProblem: (error: unknown) => void = () => {}): Memory | null {
  const connector = connectorIn(env);
  if (!connector) return null;

  async function ask(path: string, body: object, signal?: AbortSignal): Promise<Response> {
    const limit = AbortSignal.timeout(TIMEOUT_MS);
    const answer = await send(`${connector}${path}`, {
      method: "POST", headers: { "content-type": "application/json", ...VERSION }, body: JSON.stringify(body), signal: signal ? AbortSignal.any([signal, limit]) : limit,
    }).catch(() => null);
    if (!answer) throw new MemoryFailed("Pinecone could not be reached");
    // What it answered could repeat an old screen, so only the number is kept.
    if (!answer.ok) throw new MemoryFailed(`Pinecone answered ${answer.status}`);
    return answer;
  }
  /** The most similar records, best first. Null when it could not be asked. */
  async function search(namespace: "repairs" | "ways", query: string, fields: string[], most: number, signal: AbortSignal) {
    try {
      const answer = await ask(`${documentsIn(namespace)}/search`, { top_k: most, score_by: [{ type: "embed", fields: ["failure"], query }], include_fields: fields }, signal);
      const found = Matches.safeParse(await answer.json().catch(() => null));
      if (!found.success) throw new MemoryFailed("Pinecone's answer could not be read");
      return found.data.matches.slice(0, most);
    } catch (error) {
      onProblem(error);
      return null;
    }
  }
  // The same lesson always gets the same id, so learning it again adds nothing.
  const withId = (lesson: Record<string, string>) => ({ _id: new Bun.CryptoHasher("sha256").update(JSON.stringify(lesson)).digest("hex"), ...lesson });

  return {
    allowsPrivate: env.ATTIC_MEMORY_PRIVATE?.trim() === "1",
    async recall(failure, signal) {
      const found = await search("repairs", failure, ["change"], MOST, signal);
      return found && found.flatMap(({ change }) => readAs(Change, change) ?? []);
    },
    async recallWay(screen, signal) {
      const [best] = (await search("ways", screen, ["plan", "title"], 1, signal)) ?? [];
      const plan = best && readAs(ProofPlan, best.plan);
      return plan ? { plan, title: freeTitle(best.title) } : null;
    },
    async learn(lessons, way) {
      if (lessons.length > 0) {
        await ask(`${documentsIn("repairs")}/upsert`, { documents: lessons.map(({ failure, change }) => withId({ failure, change: JSON.stringify(change) })) }).catch(onProblem);
      }
      // `failure` is the one field that the index compares. Here it holds the screen that the program starts on.
      if (way) await ask(`${documentsIn("ways")}/upsert`, { documents: [withId({ failure: way.screen, plan: JSON.stringify(way.plan), title: freeTitle(way.title) ?? "" })] }).catch(onProblem);
    },
  };
}

/** Makes the index when it isn't there, and waits until it can be used. True when it was made now. */
export async function makeIndex(env: Record<string, string | undefined>, send: Send = fetch, { pollMs = 2_000, tries = 45 } = {}): Promise<boolean> {
  const connector = connectorIn(env);
  if (!connector) throw new MemoryFailed("ATTIC_PINECONE_URL is not set");
  const look = async () => {
    const answer = await send(`${connector}/indexes/${INDEX}`, { headers: VERSION, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (answer.status === 404) return null;
    if (!answer.ok) throw new MemoryFailed(`Pinecone answered ${answer.status}`);
    return z.object({ status: z.object({ ready: z.boolean() }) }).parse(await answer.json()).status.ready;
  };
  let ready = await look();
  const isNew = ready === null;
  if (isNew) {
    const made = await send(`${connector}/indexes`, {
      method: "POST", headers: { "content-type": "application/json", ...VERSION }, signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({ name: INDEX, schema: { fields: { failure: { type: "string", embed: {} } } } }),
    });
    if (!made.ok && made.status !== 409) throw new MemoryFailed(`Pinecone answered ${made.status}`);
  }
  for (let tried = 0; !ready; tried++) {
    if (tried === tries) throw new MemoryFailed("The index is not ready yet");
    await Bun.sleep(pollMs);
    ready = await look();
  }
  return isNew;
}

/** The one gate for private repairs. Asking sends the old screen away just as learning does, so both are shut. */
export const memoryFor = (memory: Memory | null | undefined, isPublic: boolean) => (memory && (isPublic || memory.allowsPrivate) ? memory : undefined);

/** Anything that doesn't fit our own rules is dropped, like an answer from the model. */
function readAs<T>(shape: z.ZodType<T>, stored: unknown): T | null {
  try {
    return shape.parse(JSON.parse(stored as string));
  } catch {
    return null;
  }
}

/** A stored name is shown to people, so only names that we know pass. That also keeps a family's own title here. */
const freeTitle = (title: unknown) => PROGRAMS.find((each) => each.title === title)?.title ?? null;

/** Null when the program left no words behind. */
export const failureIn = (attempt: Attempt, files: string[]) => wordsOn(attempt, files, -1, "ended");
/** Null when the program shows no words when it starts. */
export const firstScreenIn = (attempt: Attempt, files: string[]) => wordsOn(attempt, files, 0, "started");

function wordsOn({ evidence }: Attempt, files: string[], which: 0 | -1, what: "started" | "ended"): string | null {
  const screen = (evidence.screens.at(which)?.text ?? "").replaceAll("\ufffd", " ").replace(/\s+/g, " ").trim();
  if (!screen) return null;
  const ending = (path: string) => path.split("/").at(-1)!.split(".")[1] ?? "";
  const others = [...new Set(files.map(ending))].filter((each) => each && !["EXE", "COM", "BAT"].includes(each)).sort().slice(0, 8);
  return `${ending(evidence.config.command)} program${others.length > 0 ? ` with ${others.join(", ")} files` : ""}. It ${what} on: ${screen}`.slice(0, MAX_FAILURE);
}

/** Each change that was kept, with the failure it got past. */
export function lessonsFrom(attempts: Attempt[], files: string[]): Lesson[] {
  const kept = attempts.filter((attempt) => attempt.kept);
  return kept.slice(1).flatMap(({ change }, i) => {
    const before = kept[i]!;
    const failure = before.verdict === "dead" ? failureIn(before, files) : null;
    return change && failure ? [{ failure, change }] : [];
  });
}
