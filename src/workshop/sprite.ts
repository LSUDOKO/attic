import type { DiskFile, Evidence } from "../types";
import type { Workshop } from "./index";
import type { Control } from "./sprite-env";
import { type ApiOptions, SpriteFailed, spritesApi } from "./sprites-api";

export type SpriteOptions = Omit<ApiOptions, "api"> & {
  /** Saves the Bench and takes it back. */
  control: Control;
  /** Only for a family's own Sprite, which needs more than a service grant can give. Without it there is none. */
  api?: string;
  /** The Bench's internal address, and the name of its Sprite. */
  benchUrl: string;
  bench: string;
};

const RUN_EXTRA_MS = 60_000;
const familySprite = (name: string) => `attic-family-${name.slice(-12)}`;

/** Repairs on another Sprite. Going back is a real restore of that Sprite. With the API, the family gets a real fork of it. */
export function spriteWorkshop({ control, api, token, benchUrl, bench, send = fetch, pollMs = 500, startMs = 120_000 }: SpriteOptions): Workshop {
  const sprites = api ? spritesApi({ api, token, send, pollMs, startMs }) : null;
  const benchRoot = benchUrl.replace(/\/+$/, "");
  let count = 0;

  async function ask(path: string, body?: object | FormData, limitMs = 60_000): Promise<any> {
    const answer = await send(`${benchRoot}/bench/${path}`, {
      method: body ? "POST" : "GET", signal: AbortSignal.timeout(limitMs), body: body && (body instanceof FormData ? body : JSON.stringify(body)),
    });
    if (!answer.ok) throw new SpriteFailed(`The Bench answered ${answer.status}`);
    return answer.json();
  }

  async function checkpoint(): Promise<string> {
    const id = `attic-${Date.now().toString(36)}-${++count}`;
    await control("checkpoint", bench, id);
    return id;
  }

  return {
    checkpoint,

    async load(files: DiskFile[]) {
      const form = new FormData();
      for (const { path, contents } of files) form.append(path, new Blob([contents as BlobPart]));
      await ask("load", form);
    },

    async restore(id) {
      const { boot } = await ask("boot");
      await control("restore", bench, id);
      // The old program can still answer for a moment, so wait for a new one.
      const end = performance.now() + startMs;
      for (;;) {
        const now = await ask("boot", undefined, 5_000).catch(() => null);
        if (now && now.boot !== boot) return;
        if (performance.now() > end) throw new SpriteFailed("The Bench did not come back after a restore");
        await Bun.sleep(pollMs);
      }
    },

    change: (changes) => (changes.length === 0 ? Promise.resolve() : ask("change", changes)),

    async run(job) {
      const answer = await ask("run", job, job.limitMs + RUN_EXTRA_MS);
      if (!answer.done) throw new SpriteFailed("The Bench could not run the program");
      return answer.done as Evidence;
    },

    canHandOver: sprites !== null,

    async handOver(name, recipe) {
      if (!sprites) throw new SpriteFailed("There is no Sprites API here to make a family Sprite with");
      const { url: path } = await ask("hand-over", { name, recipe });
      const family = familySprite(name);
      await sprites("POST", `${bench}/fork`, { id: await checkpoint(), new_sprite_name: family });
      // A fork has the Bench's labels, so until this is done the Desk could still reach it.
      await sprites("PUT", family, { labels: ["family"] });
      const { process } = (await sprites("GET", `${bench}/services/bench`)).data;
      await sprites("DELETE", `${family}/services/bench`);
      await sprites("PUT", `${family}/services/http`, {
        endpoint: { port: 8080, protocol: "http" }, restart: "always",
        process: { ...process, env: { ...process?.env, ATTIC_ROLE: "family", NODE_ENV: "production" } },
      });
      // Relatives have no Fly.io account. The long random name in the link is what lets them in.
      await sprites("PUT", family, { url_settings: { auth: "public" } });
      const sprite = await sprites("GET", family);
      if (typeof sprite.url !== "string" || !sprite.url.startsWith("https://")) throw new SpriteFailed("The family's Sprite has no address");
      return { url: new URL(path, sprite.url).href };
    },

    async forget(name) {
      if (!/^[a-z0-9-]{20,64}$/.test(name)) throw new Error("Not a family name");
      if (!sprites) throw new SpriteFailed("There is no Sprites API here to delete it with");
      await sprites("DELETE", familySprite(name)).catch((error) => {
        if (!(error instanceof SpriteFailed && error.status === 404)) throw error;
      });
    },
  };
}
