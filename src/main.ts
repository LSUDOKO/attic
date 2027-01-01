import { boxFromEnv } from "./export/box";
import { memoryFromEnv } from "./repair/memory";
import { modelAdvisor, modelFromEnv } from "./repair/model";
import { startApp } from "./server/app";
import { clerkFrom, clerkHost, clerkOwner } from "./server/clerk";
import { lastReports, startErrorReports } from "./server/errors";
import { localOwner } from "./server/owner";
import { buildPage } from "./server/page";
import { readSettings } from "./server/settings";
import { voiceFromEnv } from "./voice/deepgram";
import { localWorkshop } from "./workshop/local";
import { spriteWorkshop } from "./workshop/sprite";
import { spriteEnv } from "./workshop/sprite-env";

const settings = readSettings(process.env);
const model = modelFromEnv(process.env);
const voice = voiceFromEnv(process.env);
const { keys, missing } = clerkFrom(settings);
const report = startErrorReports(settings.SENTRY_DSN, settings.ATTIC_ROLE);
const onFailure = (error: unknown) => {
  console.error("failure:", error instanceof Error ? error.name : typeof error);
  report(error);
};

const box = boxFromEnv(process.env);
const memory = memoryFromEnv(process.env, fetch, onFailure);

const { ATTIC_BENCH_URL: benchUrl, ATTIC_BENCH_SPRITE: bench, ATTIC_SPRITES_API: api, ATTIC_SPRITES_TOKEN: token } = settings;
if (settings.ATTIC_ROLE === "desk" && !(benchUrl && bench)) throw new Error("A desk needs ATTIC_BENCH_URL and ATTIC_BENCH_SPRITE.");

const app = await startApp({
  settings,
  workshop: benchUrl && bench ? spriteWorkshop({ control: spriteEnv(), api, token, benchUrl, bench }) : localWorkshop(settings.ATTIC_DATA),
  isOwner: keys ? clerkOwner(keys) : localOwner(settings),
  advisorFor: model ? (story) => modelAdvisor({ ...model, story, onProblem: onFailure }) : undefined,
  voice,
  memory,
  box,
  page: await buildPage({ signIn: keys ? clerkHost(keys.publishableKey) : undefined, errors: settings.SENTRY_DSN && new URL(settings.SENTRY_DSN).host }, settings.ATTIC_URL),
  onFailure,
  publicSettings: { model: model !== null, clerkKey: keys?.publishableKey ?? null, sentryDsn: settings.SENTRY_DSN ?? null },
});
console.log(`Attic (${settings.ATTIC_ROLE}) is open on port ${app.server.port}. Data is in ${settings.ATTIC_DATA}.`);
if (!keys) console.log(`Sign-in is not set up, so the owner's pages are ${settings.ATTIC_LOCAL_OWNER === "1" && !settings.production ? "open on this computer only" : "shut"}. Missing: ${missing.join(", ")}.`);
console.log(`Model: ${model ? "on" : "off, known fixes only"}. Voice: ${voice ? "on" : "off"}. Repair memory: ${memory ? "on" : "off"}. Box: ${box ? "on" : "off"}. Error reports: ${settings.SENTRY_DSN ? "on" : "off"}.`);

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, async () => {
    // Every open machine saves its disk first.
    await app.stop();
    await lastReports();
    process.exit(0);
  });
}
