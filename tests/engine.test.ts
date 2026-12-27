import { afterEach, describe, expect, test } from "bun:test";
import { Machine, MachineGone, type DiskFile } from "../src/engine/machine";
import { DEFAULT_CONFIG, type MachineConfig } from "../src/types";

const bytes = (text: string) => new TextEncoder().encode(text.replaceAll("\n", "\r\n"));
const file = (path: string, text: string): DiskFile => ({ path, contents: bytes(text) });
// Prints every key it is given: xor ax,ax / int 16h / mov ah,0Eh / int 10h / jmp back
const ECHO: DiskFile = { path: "ECHO.COM", contents: new Uint8Array([0x31, 0xc0, 0xcd, 0x16, 0xb4, 0x0e, 0xcd, 0x10, 0xeb, 0xf6]) };
// Turns interrupts off and loops for ever: cli / jmp $
const HANG: DiskFile = { path: "HANG.COM", contents: new Uint8Array([0xfa, 0xeb, 0xfe]) };

const running: Machine[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((machine) => machine.stop()));
});

async function start(command: string, files: DiskFile[], more: Partial<MachineConfig> & { folders?: string[]; timeLimitMs?: number } = {}) {
  const { folders, timeLimitMs = 30_000, ...config } = more;
  const machine = await Machine.start({ config: { ...DEFAULT_CONFIG, ...config, command }, files, folders, timeLimitMs });
  running.push(machine);
  return machine;
}
const alive = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

describe("the screen", () => {
  test.concurrent.each(["svga_s3", "vgaonly", "ega", "cga", "tandy", "hercules"] as const)("is read exactly on a %s card", async (card) => {
    // These run side by side, so each stops its own machine and stays out of the shared clean-up.
    const config = { ...DEFAULT_CONFIG, machine: card, command: "GO.BAT" };
    const files = [file("GO.BAT", "@echo Invoice #1042: Paid {ok}\n@pause\n")];
    const machine = await Machine.start({ config, files, timeLimitMs: 20_000 });
    try {
      expect(await machine.waitForText("Invoice #1042: Paid {ok}")).toBe(true);
      const shot = await machine.shot();
      expect(Buffer.from(shot.png, "base64").subarray(1, 4).toString()).toBe("PNG");
    } finally {
      await machine.stop();
    }
  }, 20_000);

  test("takes typed text, capitals and symbols", async () => {
    const machine = await start("ECHO.COM", [ECHO]);
    const typed = `Dad's "Shop" <1994> $5.50 + 10% = ok? {~}`;
    await machine.press({ type: "text", text: typed });
    expect(await machine.waitForText(typed)).toBe(true);
  }, 20_000);

  test("answers a question it was told about before anything else", async () => {
    const machine = await start("ASK.BAT", [file("ASK.BAT", "@echo Colour monitor?\n@pause\n@echo Main menu\n@pause\n")]);
    const state = await machine.launch([{ kind: "answerPrompt", whenScreenHas: "Colour monitor?", keys: [{ type: "key", key: "enter" }] }]);
    expect(state.phase).toBe("running");
    expect(await machine.text()).toContain("Main menu");
  }, 20_000);
});

describe("the disk", () => {
  test("reports new, changed and deleted files and empty folders, and none of our helpers", async () => {
    const machine = await start(
      "GO.BAT",
      [file("GO.BAT", "@echo new> NEW.TXT\n@echo changed> OLD.TXT\n@del GONE.TXT\n@echo n> SUB\\N.TXT\n@md MADE\n@echo done\n@pause\n"),
        file("OLD.TXT", "old"), file("GONE.TXT", "gone"), file("SUB/KEPT.TXT", "kept")],
      { folders: ["ASKED"] },
    );
    await machine.waitForText("done");
    const { files, folders, deleted } = await machine.changes("start");
    expect(Object.fromEntries(files.map((f) => [f.path, new TextDecoder().decode(f.contents).trim()]))).toEqual({
      "NEW.TXT": "new", "OLD.TXT": "changed", "SUB/N.TXT": "n",
    });
    expect(folders.toSorted()).toEqual(["ASKED", "MADE", "SUB"]);
    expect(deleted).toEqual(["GONE.TXT"]);
    expect((await machine.changes("last")).files).toEqual([]);
  }, 20_000);
});

describe("a program that stops", () => {
  test("is noticed even after we have looked many times", async () => {
    const machine = await start("GO.BAT", [file("GO.BAT", "@pause\n")]);
    expect((await machine.launch([])).phase).toBe("running");
    await Promise.all([machine.look(), machine.look(), machine.changes("last")]);
    await machine.press({ type: "key", key: "enter" });
    expect((await machine.settle()).phase).toBe("ended");
  }, 20_000);

  test("leaves no DOS prompt behind", async () => {
    const machine = await start("GO.BAT", [file("GO.BAT", "@echo bye\n")]);
    expect((await machine.launch([])).phase).toBe("ended");
    await machine.press({ type: "text", text: "echo x> HACK.TXT" });
    await machine.press({ type: "key", key: "enter" });
    expect(await machine.text()).not.toContain("HACK");
    expect((await machine.changes("start")).files).toEqual([]);
  }, 20_000);
});

describe("limits", () => {
  test("a hung program is killed within its time limit", async () => {
    const began = performance.now();
    const machine = await start("HANG.COM", [HANG], { timeLimitMs: 1_500 });
    expect(await machine.gone).toBe("time limit");
    expect(performance.now() - began).toBeLessThan(2_500);
    expect(alive(machine.pid)).toBe(false);
    expect(machine.text()).rejects.toBeInstanceOf(MachineGone);
  }, 10_000);

  test("a process that stops answering altogether is killed too", async () => {
    const machine = await start("ECHO.COM", [ECHO], { timeLimitMs: 2_000 });
    process.kill(machine.pid, "SIGSTOP");
    const question = machine.text().catch((error) => error);
    expect(await machine.gone).toBe("time limit");
    expect(await question).toBeInstanceOf(MachineGone);
    expect(alive(machine.pid)).toBe(false);
  }, 10_000);

  test("two machines run at once without mixing screens, keys or disks", async () => {
    const [a, b] = await Promise.all([start("ECHO.COM", [ECHO, file("A.TXT", "a")]), start("ECHO.COM", [ECHO])]);
    await Promise.all([a!.press({ type: "text", text: "only-in-a" }), b!.press({ type: "text", text: "only-in-b" })]);
    await Promise.all([a!.waitForText("only-in-a"), b!.waitForText("only-in-b")]);
    expect(await a!.text()).not.toContain("only-in-b");
    expect(await b!.text()).not.toContain("only-in-a");
    expect(a!.pid).not.toBe(b!.pid);
    await a!.stop();
    expect(await b!.text()).toContain("only-in-b");
  }, 20_000);
});

test("a config that could smuggle a command into DOS is refused", () => {
  const evil = [{ env: { A: "1\ndel *.*" } }, { workDir: "..\\X" }, { command: "GO.BAT & DEL" }, { command: "CON.COM" }];
  for (const config of evil) {
    expect(Machine.start({ config: { ...DEFAULT_CONFIG, command: "GO.BAT", ...config }, files: [], timeLimitMs: 1_000 })).rejects.toThrow();
  }
});
