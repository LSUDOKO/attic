import { SpriteFailed } from "./sprites-api";

/** What one Sprite may do to another, with a service grant for exactly that. */
export type Control = (what: "checkpoint" | "restore", sprite: string, id: string) => Promise<void>;

const TRIES = 6;

/**
 * Fly.io's own command inside every Sprite. Fly.io knows which Sprite is asking, so there is no token.
 * A connector can't do this: the gateway refuses one that points at the Sprites API.
 */
export const spriteEnv = ({ command = "/.sprite/bin/sprite-env", waitMs = 4_000, limitMs = 120_000 } = {}): Control => async (what, sprite, id) => {
  for (let attempt = 1; ; attempt++) {
    const run = Bun.spawn([command, "sprite", what, sprite, id], { stdout: "ignore", stderr: "pipe", timeout: limitMs });
    const [said, status] = await Promise.all([new Response(run.stderr).text(), run.exited]);
    if (status === 0) return;
    const code = said.match(/status=(\d{3})/)?.[1];
    // 30 of these a minute are allowed.
    if ((code !== "429" && code !== "503") || attempt === TRIES) throw new SpriteFailed(`${what} of SPRITE answered ${code ?? `exit ${status}`}`, code ? Number(code) : undefined);
    await Bun.sleep(waitMs * attempt);
  }
};
