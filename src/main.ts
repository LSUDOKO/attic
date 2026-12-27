import { join } from "node:path";
import { modelAdvisor, modelFromEnv } from "./repair/model";
import { startApp } from "./server/app";
import { localOwner } from "./server/owner";
import { buildPage } from "./server/page";
import { readSettings } from "./server/settings";
import { localWorkshop } from "./workshop/local";

const settings = readSettings(process.env);
const model = modelFromEnv(process.env);
const onFailure = (error: unknown) => console.error("failure:", error instanceof Error ? error.name : typeof error);

const app = await startApp({
  settings,
  workshop: localWorkshop(settings.ATTIC_DATA),
  isOwner: localOwner(settings),
  advisorFor: model ? (story) => modelAdvisor({ ...model, story, onProblem: onFailure }) : undefined,
  page: await buildPage(),
  onFailure,
  publicSettings: { model: model !== null },
});
console.log(`Attic (${settings.ATTIC_ROLE}) is open on port ${app.server.port}. Data is in ${join(settings.ATTIC_DATA)}.`);

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, async () => {
    // Every open machine saves its disk first.
    await app.stop();
    process.exit(0);
  });
}
