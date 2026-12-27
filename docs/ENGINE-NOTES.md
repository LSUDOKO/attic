# Engine notes

Tested on December 27, 2026 with Bun 1.4.4 on Linux, using `emulators` 8.5.3 (DOSBox compiled to WebAssembly, 1.4 MB).

## What works

`tests/engine-spike.test.ts` shows all of this, and it runs in CI:

- DOS boots inside Bun with no display, no Xvfb and no native DOSBox.
- We can read the text screen exactly, with no OCR and no AI.
- We can type keys, create a file and read it back from the DOS disk.

## How exact screen reading works

The screen arrives as 640 × 400 pixels, which is 80 × 25 cells of 8 × 16 pixels. A 43-byte DOS program prints all 256 characters once. We record the pixel pattern of each, then match every later cell against that list. Inverted colours use the flipped pattern. Seven patterns are shared, such as the blank ones, and any of their characters is acceptable.

If a cell matches nothing, the program is in graphics mode or has loaded its own font. Return "not readable as text" and send the picture to the model instead.

## Things that will catch you out

| Trap | What to do |
|---|---|
| `emulators` sets a global and expects a browser | `import "emulators"`, then read `globalThis.emulators` |
| `pathPrefix` | Must be a **file path** ending in `/` (`…/node_modules/emulators/dist/`), not a URL. A URL fails with `ENOENT` |
| `screenshot()` needs `ImageData` | Bun has none. Define a small class on `globalThis` first |
| `onFrame` may never fire on a still screen | Use `await ci.screenshot()`. It returns RGBA |
| `getRunningProgram()` | Returns `null`, not a promise, on this engine. Don't rely on it |
| Files | Pass them as `{ path, contents }` next to `{ dosboxConf, jsdosConf: { version: "8" } }`. Mount with `mount c .` |
| Keys | Letters use uppercase ASCII codes, Enter is 257 and left Shift is 340. Leave about 45 ms between keys |
| After Enter | Wait for the screen to change and then settle. Don't use fixed waits in real code |

Useful calls: `fsTree()`, `fsReadFile(path)`, `persist(true)`, `exit()`.

## Not tested yet

- Two machines in one process. Consider one Bun subprocess for each machine, so a hang can be killed
- Graphics modes, a mouse, sound and 40-column text
- Speed on a Sprite
- `emulators` also contains DOSBox-X, which may help with programs that plain DOSBox can't run
