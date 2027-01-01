/**
 * Answers Attic's model requests with Claude Code, for a computer that is signed in to it and has no API key.
 *
 *   bun ops/claude-code-model.ts &
 *   ATTIC_MODEL=claude-opus-5-6 ATTIC_MODEL_URL=http://127.0.0.1:8791 bun corpus/evaluate.ts mined
 *
 * Only for your own computer. On a Sprite, the model is asked through the Anthropic connector.
 * Claude Code gets no tools, no settings and an empty folder, so the model knows only what Attic sends.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const LIMIT_MS = 115_000;

type Body = { model: string; system: string; output_config: { effort: string; format: { schema: object } }; messages: object[] };
type Result = { subtype: string; is_error: boolean; structured_output?: object };

export function commandFor({ model, system, output_config: { effort, format } }: Body): string[] {
  return [
    "claude", "-p", "--restricted", "--safe-mode", "--strict-mcp-config", "--no-session-persistence", "--tools", "",
    "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
    "--model", model, "--effort", effort, "--system-prompt", system, "--json-schema", JSON.stringify(format.schema),
  ];
}

/** The last line says how it went. Anything but a finished answer in the asked form is a failure. */
export function answerFrom(output: string): object | null {
  const lines = output.split("\n").filter((line) => line.startsWith("{"));
  const result = lines.map((line) => JSON.parse(line) as { type: string } & Result).findLast(({ type }) => type === "result");
  if (!result || result.is_error || !result.structured_output) return null;
  return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(result.structured_output) }] };
}

async function ask(body: Body): Promise<Response> {
  const folder = await mkdtemp(join(tmpdir(), "attic-model-"));
  try {
    const process = Bun.spawn(commandFor(body), {
      cwd: folder, stdin: new Blob([JSON.stringify({ type: "user", message: body.messages[0] }) + "\n"]), stdout: "pipe", stderr: "ignore", timeout: LIMIT_MS, killSignal: "SIGKILL",
    });
    const answer = answerFrom(await new Response(process.stdout).text());
    console.log(answer ? "answered" : "no usable answer");
    return answer ? Response.json(answer) : new Response("No usable answer", { status: 502 });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const server = Bun.serve({
    hostname: "127.0.0.1", port: Number(process.env.PORT ?? 8791), idleTimeout: 120,
    fetch: async (request) => (request.method === "POST" && new URL(request.url).pathname === "/v1/messages" ? ask((await request.json()) as Body) : new Response("Not found", { status: 404 })),
  });
  console.log(`Claude Code answers at ${server.url.origin}`);
}
