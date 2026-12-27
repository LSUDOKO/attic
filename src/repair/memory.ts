import { z } from "zod";
import { Change } from "../types";
import type { Attempt } from "./loop";

/** A failure as another repair could meet it again: what kind of program it was, and what its last screen said. */
export type Lesson = { failure: string; change: Change };
/** What earlier repairs learned. Attic works the same without it. */
export type Memory = {
  /** Changes that were kept after a similar failure, best first. They are only suggestions. Null when it could not be asked. */
  recall(failure: string, signal: AbortSignal): Promise<Change[] | null>;
  /** Never fails. A lesson that can't be written down is lost, and the repair is not. */
  learn(lessons: Lesson[]): Promise<void>;
  /** The owner allows screens of private repairs to leave this computer. */
  allowsPrivate: boolean;
};

/** Each one costs an attempt when it is wrong, so a bad record can't use them all up. */
const MOST = 3;
const TIMEOUT_MS = 10_000;
// A question to Pinecone may be 10,000 bytes at most.
const MAX_FAILURE = 2_000;
const INDEX = "attic-memory";
// Pinecone's Documents API. That a connector takes these paths behind /indexes/NAME is put together from two documents and not yet tried.
const DOCUMENTS = `/indexes/${INDEX}/namespaces/repairs/documents`;
const Matches = z.object({ matches: z.array(z.object({ change: z.unknown() })) });

export class MemoryFailed extends Error {}

/** Through a Sprite's connector, which holds the key. Null when none is set. */
export function memoryFromEnv(
  env: Record<string, string | undefined>, send: (url: string, init: RequestInit) => Promise<Response> = fetch, onProblem: (error: unknown) => void = () => {},
): Memory | null {
  const connector = env.ATTIC_PINECONE_URL?.trim().replace(/\/+$/, "");
  if (!connector) return null;

  async function ask(action: "search" | "upsert", body: object, signal?: AbortSignal): Promise<Response> {
    const limit = AbortSignal.timeout(TIMEOUT_MS);
    const answer = await send(`${connector}${DOCUMENTS}/${action}`, {
      method: "POST", headers: { "content-type": "application/json", "x-pinecone-api-version": "2026-10" }, body: JSON.stringify(body), signal: signal ? AbortSignal.any([signal, limit]) : limit,
    }).catch(() => null);
    if (!answer) throw new MemoryFailed("Pinecone could not be reached");
    // What it answered could repeat an old screen, so only the number is kept.
    if (!answer.ok) throw new MemoryFailed(`Pinecone answered ${answer.status}`);
    return answer;
  }

  return {
    allowsPrivate: env.ATTIC_MEMORY_PRIVATE?.trim() === "1",
    async recall(failure, signal) {
      try {
        const answer = await ask("search", { top_k: MOST, score_by: [{ type: "embed", fields: ["failure"], query: failure }], include_fields: ["change"] }, signal);
        const found = Matches.safeParse(await answer.json().catch(() => null));
        if (!found.success) throw new MemoryFailed("Pinecone's answer could not be read");
        return found.data.matches.slice(0, MOST).flatMap(({ change }) => readChange(change));
      } catch (error) {
        onProblem(error);
        return null;
      }
    },
    async learn(lessons) {
      if (lessons.length === 0) return;
      // The same lesson always gets the same id, so learning it again adds nothing.
      const documents = lessons.map(({ failure, change }) => ({ failure, change: JSON.stringify(change) })).map((lesson) => ({ _id: new Bun.CryptoHasher("sha256").update(JSON.stringify(lesson)).digest("hex"), ...lesson }));
      await ask("upsert", { documents }).catch(onProblem);
    },
  };
}

/** The one gate for private repairs. Asking sends the old screen away just as learning does, so both are shut. */
export const memoryFor = (memory: Memory | null | undefined, isPublic: boolean) => (memory && (isPublic || memory.allowsPrivate) ? memory : undefined);

/** Anything that isn't on the closed list of changes is dropped, like an answer from the model. */
function readChange(stored: unknown): Change[] {
  try {
    return [Change.parse(JSON.parse(stored as string))];
  } catch {
    return [];
  }
}

/** Null when the program left no words behind. */
export function failureIn({ evidence }: Attempt, files: string[]): string | null {
  const screen = (evidence.screens.at(-1)?.text ?? "").replaceAll("\ufffd", " ").replace(/\s+/g, " ").trim();
  if (!screen) return null;
  const ending = (path: string) => path.split("/").at(-1)!.split(".")[1] ?? "";
  const others = [...new Set(files.map(ending))].filter((each) => each && !["EXE", "COM", "BAT"].includes(each)).sort().slice(0, 8);
  return `${ending(evidence.config.command)} program${others.length > 0 ? ` with ${others.join(", ")} files` : ""}. It ended on: ${screen}`.slice(0, MAX_FAILURE);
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
