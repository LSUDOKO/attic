import { rm } from "node:fs/promises";
import { join } from "node:path";
import { $ } from "bun";

/** A fresh Attic with our own test program on the shelf, repaired for real, and an owner on this computer. */
const root = join(import.meta.dir, "../.e2e-data");
await rm(root, { recursive: true, force: true });
const env = { ...process.env, ATTIC_DATA: root, ATTIC_LOCAL_OWNER: "1", ATTIC_ROLE: "all", ATTIC_MACHINES: "24" };
// The tests must not depend on anybody's keys.
for (const name of ["ATTIC_MODEL", "ATTIC_MODEL_URL", "ANTHROPIC_API_KEY", "ATTIC_VOICE_URL", "DEEPGRAM_API_KEY", "CLERK_PUBLISHABLE_KEY", "SENTRY_DSN"]) delete (env as Record<string, unknown>)[name];
await $`bun ops/seed-shelf.ts shop-ledger`.env(env as Record<string, string>);
Object.assign(process.env, env);
for (const name of Object.keys(process.env)) if (!(name in env)) delete process.env[name];
await import("../src/main");
