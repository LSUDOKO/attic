/** Written from Fly.io's own API description, version 2026-12-01. https://api.sprites.dev/openapi.json */
export const API_VERSION = "2026-12-01";
export type ApiOptions = {
  /** Where the Sprites API answers: a connector's address that holds the token, or https://api.sprites.dev */
  api: string;
  /** Only when there is no connector. */
  token?: string;
  send?: (url: string, init: RequestInit) => Promise<Response>;
  /** How long to wait between two looks, and at most for a Sprite that is starting again. */
  pollMs?: number;
  startMs?: number;
};
export type SpritesApi = ReturnType<typeof spritesApi>;

const TRIES = 6;

export class SpriteFailed extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

/** Calls the Sprites API. A path is about one Sprite, `NAME/services`, unless it starts with a slash. */
export function spritesApi({ api, token, send = fetch, pollMs = 500, startMs = 120_000 }: ApiOptions) {
  const root = api.replace(/\/+$/, "");

  /** Many answers are a list of events, and a failure can come after a good start. The last event is the result. */
  return async function sprites(method: string, path: string, body?: object | Uint8Array<ArrayBuffer>): Promise<any> {
    const where = path.replace(/^[^/]+/, "SPRITE").replace(/\?.*/, "");
    for (let attempt = 1; ; attempt++) {
      const answer = await send(`${root}/v1/${path.startsWith("/") ? path.slice(1) : `sprites/${path}`}`, {
        method, signal: AbortSignal.timeout(startMs),
        headers: { "sprites-api-version": API_VERSION, ...(body && { "content-type": body instanceof Uint8Array ? "application/octet-stream" : "application/json" }), ...(token && { authorization: `Bearer ${token}` }) },
        body: body && (body instanceof Uint8Array ? body : JSON.stringify(body)),
      });
      const text = await answer.text();
      if ((answer.status === 429 || answer.status === 503) && attempt < TRIES) {
        await Bun.sleep(Math.min(Number(answer.headers.get("retry-after")) * 1_000 || pollMs * 2 ** attempt, 60_000));
        continue;
      }
      // What it said could hold names, so only the number and the code are kept.
      if (!answer.ok) throw new SpriteFailed(`${method} ${where} answered ${answer.status}`, answer.status);
      const isList = answer.headers.get("content-type")?.includes("ndjson");
      const events = !text.trim() ? [] : isList ? text.split("\n").filter((line) => line.trim()).map((line) => JSON.parse(line)) : [JSON.parse(text)];
      const failed = events.find((event) => event.error || event.type === "error");
      if (failed) {
        const code = String(failed.code ?? failed.error?.code ?? "error").replace(/[^\w.-]/g, "").slice(0, 60);
        // Inside a list, the real API says "service_not_found" and answers 200.
        throw new SpriteFailed(`${method} ${where} failed: ${code}`, code.endsWith("not_found") ? 404 : undefined);
      }
      return events.at(-1);
    }
  };
}
