# Engine notes

Tested on December 27, 2026 with Bun 1.4.5 on Linux, using `emulators` 8.5.3 (DOSBox compiled to WebAssembly, 1.4 MB).

## What works

`tests/engine.test.ts` shows all of this:

- DOS boots inside Bun with no display, no Xvfb and no native DOSBox. A small program starts in about 120 ms on the cloud machine.
- The text screen is read exactly on all six graphics cards, with no OCR and no AI.
- Keys, capitals, symbols, arrows, F1 to F10 and Ctrl, Alt or Shift with another key.
- New, changed, deleted and nested files, and empty folders.
- Each machine is its own Bun subprocess. One that hangs is killed on time, and two at once don't mix.

## How a machine is laid out

- **Drive C** is the person's disk and nothing else.
- **Drive Y** holds our helpers. `STARTED` and `ENDED` are empty files the start-up script writes, so we know when the program begins and ends.
- When the program ends, `HALT.COM` takes over for good. There is never a DOS prompt of ours to type at.
- `WATCH.COM` (`src/engine/watch.asm`, 259 bytes) stays in memory next to the program. It writes down each time the program starts `COMMAND.COM`, because words typed into DOS prove nothing. It also makes the emulator hand over every write at once, so a program that never closes its data file doesn't lose its last records.

## How exact screen reading works

`src/engine/fonts.asm` ran once inside the emulator and saved its built-in fonts to `fonts.bin`. Each cell on screen is compared with those characters. A cell and its inverse count as the same.

| Card | Picture | Font |
|---|---|---|
| `svga_s3` | 640 × 400 | 8 × 16 |
| `vgaonly` | 720 × 400 | 9 dots wide, and 19 characters such as `0`, `M` and `v` are drawn differently |
| `ega`, `hercules` | 640 × 350 | 8 × 14 |
| `cga`, `tandy` | 640 × 400 | 8 × 8, each row drawn twice |

40 columns and 43 or 50 rows are worked out from the same fonts. If more than 1 cell in 10 matches nothing, `text` is null and only the picture is returned.

## Things that will catch you out

| Trap | What to do |
|---|---|
| `emulators` sets a global and expects a browser | `import "emulators"`, then read `globalThis.emulators` |
| `pathPrefix` | Must be a **file path** ending in `/`, not a URL. A URL fails with `ENOENT` |
| `screenshot()` needs `ImageData` | Bun has none. Define a small class on `globalThis` first |
| `screenshot()` right after the start | Throws `No frame received` until the first frame. Wait for one |
| `onFrame` may never fire on a still screen | Use `await ci.screenshot()`. It returns RGBA |
| `getRunningProgram()` | Returns `null`. Don't rely on it |
| An empty folder passed as a file | The emulator never starts. Use `mkdir` in the start-up script |
| `persist(true)` | Meant to return only changes, but returned every file. We compare `fsTree()` and `fsReadFile()` ourselves |
| `fsReadFile()` of a missing file | Every later read of that path fails too, even once the file exists. Two reads of one file at once also fail. `child.ts` handles both |
| Keys | Letters use uppercase ASCII codes. The rest are in `src/engine/keys.ts` |

## Not tested yet

- A mouse, sound, and 40-column or 50-row text from a real program
- Speed on a Sprite
- `emulators` also contains DOSBox-X, which may help with programs that plain DOSBox can't run
