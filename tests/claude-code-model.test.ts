import { expect, test } from "bun:test";
import { answerFrom, commandFor } from "../ops/claude-code-model";

const line = (body: object) => JSON.stringify(body) + "\n";
const done = { type: "result", subtype: "success", is_error: false, structured_output: { reason: "Slower.", action: { kind: "giveUp" } } };

test("Claude Code gets no tools, no settings and no session", () => {
  const command = commandFor({ model: "a-model", system: "Rules", output_config: { effort: "medium", format: { schema: { type: "object" } } }, messages: [] });
  expect(command[command.indexOf("--tools") + 1]).toBe("");
  for (const flag of ["--restricted", "--safe-mode", "--strict-mcp-config", "--no-session-persistence"]) expect(command).toContain(flag);
  expect(command.at(-1)).toBe('{"type":"object"}');
});

test("only a finished answer in the asked form is passed on", () => {
  expect(answerFrom("starting up\n" + line({ type: "assistant" }) + line(done))).toEqual({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(done.structured_output) }] });
  expect(answerFrom(line({ ...done, is_error: true }))).toBeNull();
  expect(answerFrom(line({ ...done, structured_output: undefined }))).toBeNull();
  expect(answerFrom("")).toBeNull();
});
