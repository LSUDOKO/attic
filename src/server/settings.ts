import { z } from "zod";

const ROLES = ["all", "desk", "bench", "family"] as const;
const text = z.string().trim().optional().transform((value) => value || undefined);

const Env = z.object({
  /** `all` runs everything in one place. On Fly.io each Sprite has one role. */
  ATTIC_ROLE: z.enum(ROLES).default("all"),
  PORT: z.coerce.number().int().min(0).max(65_535).default(8080),
  ATTIC_DATA: z.string().default("data"),
  NODE_ENV: text,
  /** The address visitors use, such as https://attic.example. Sign-in accepts only this one. */
  ATTIC_URL: text,
  /** A header that the proxy in front of us always overwrites. Without one, the address of the connection counts. */
  ATTIC_IP_HEADER: text,
  /** `1` lets someone at this same computer use the owner pages without signing in. Ignored in production. */
  ATTIC_LOCAL_OWNER: text,
  /** Clerk's public values, and the one person who owns this attic. */
  CLERK_PUBLISHABLE_KEY: text,
  CLERK_JWT_PUBLIC_KEY: text,
  ATTIC_OWNER_ID: text,
  /** Where error reports go. Without it none are sent. */
  SENTRY_DSN: text,
  /** On Fly.io, the Desk repairs on another Sprite: its internal address, its name, and where the Sprites API answers. */
  ATTIC_BENCH_URL: text,
  ATTIC_BENCH_SPRITE: text,
  ATTIC_SPRITES_API: text,
  /** Only when no connector holds the token. */
  ATTIC_SPRITES_TOKEN: text,
  /** The folder at the top of the Box account where the owner drops old disks. */
  ATTIC_BOX_FOLDER: z.string().trim().max(100).regex(/^[^/\\\p{C}]*$/u).default("Attic").transform((name) => name || "Attic"),
  ATTIC_VISITS_PER_DAY: z.coerce.number().int().min(0).default(500),
  ATTIC_MACHINES: z.coerce.number().int().min(1).max(64).default(6),
});

export type Settings = z.infer<typeof Env> & { production: boolean };

export function readSettings(env: Record<string, string | undefined>): Settings {
  const settings = Env.parse(env);
  return { ...settings, production: settings.NODE_ENV === "production" };
}
