import { rm } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { Refused } from "../intake";
import { Change, type DiskFile, KeyStep, MachineConfig, type RunJob } from "../types";
import { type DiskChange, isDiskChange, Recipe, type Workshop } from "../workshop";

/** What the Desk asks of the Bench. Only the internal network leads here, and only through a service grant. */
const Job = z.strictObject({
  config: MachineConfig, answers: Recipe.shape.answers, steps: z.array(KeyStep).max(60),
  probe: z.boolean(), saves: z.boolean(), limitMs: z.int().min(1_000).max(180_000),
});
const HandOver = z.strictObject({ name: z.string().regex(/^[a-z0-9-]{20,64}$/), recipe: Recipe });

function onlyDisk(change: Change): DiskChange {
  if (!isDiskChange(change)) throw new Refused("That doesn't change the disk.");
  return change;
}

/** Changes whenever the program starts again, which is how the Desk sees that a restore is over. */
const BOOT = crypto.randomUUID();
// Fly.io gives up when an answer doesn't begin within 100 seconds. A run can take longer.
const BEAT_MS = 10_000;

export async function benchApi(request: Request, path: string, workshop: Workshop, root: string): Promise<Response | null> {
  // A fork copies the whole disk of this Sprite. An earlier family's copy must not be on it.
  const forget = () => rm(join(root, "family"), { recursive: true, force: true });
  switch (`${request.method} ${path}`) {
    case "GET /bench/boot":
      return Response.json({ boot: BOOT });
    case "POST /bench/load": {
      const files: DiskFile[] = [];
      for (const [name, file] of (await request.formData()).entries() as Iterable<[string, unknown]>) if (file instanceof File) files.push({ path: name, contents: await file.bytes() });
      if (files.length === 0) throw new Refused("No files arrived.");
      await forget();
      await workshop.load(files);
      return Response.json({});
    }
    case "POST /bench/change":
      await workshop.change(z.array(Change).max(50).parse(await request.json()).map(onlyDisk));
      return Response.json({});
    case "POST /bench/run": {
      const job = Job.parse(await request.json()) as RunJob;
      return slowly(workshop.run(job));
    }
    case "POST /bench/hand-over": {
      const { name, recipe } = HandOver.parse(await request.json());
      await forget();
      return Response.json(await workshop.handOver(name, recipe as Recipe));
    }
  }
  return null;
}

/** Sends an empty line now and then until the answer is there. JSON ignores them. */
export function slowly(work: Promise<unknown>): Response {
  let beat: Timer;
  return new Response(new ReadableStream<string>({
    async start(controller) {
      controller.enqueue("\n");
      beat = setInterval(() => controller.enqueue("\n"), BEAT_MS);
      const answer = await work.then((done) => ({ done }), () => ({ failed: true }));
      clearInterval(beat);
      controller.enqueue(JSON.stringify(answer));
      controller.close();
    },
    cancel: () => clearInterval(beat),
  }), { headers: { "content-type": "application/json" } });
}
