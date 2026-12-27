# Design

## Direction

Two worlds, and the contrast between them is the point.

- **The old computer.** Real pixels from the real program, large, never blurred, never placed inside a stock CRT picture.
- **The person.** Whose disk it was, in their words, set plainly and warmly.

Everything around the screen borrows from DOS text mode: a grid of 8 × 16 cells, double-line borders, and the 16 VGA colours. It should feel like the setup program of a good 1994 application, made by someone with taste today.

## Colour

Use the real VGA text colours and nothing else.

| Name | Hex | Use |
|---|---|---|
| Blue | `#0000AA` | Main background |
| White | `#FFFFFF` | Main text on blue |
| Yellow | `#FFFF55` | The thing to look at now |
| Light grey | `#AAAAAA` | Panels, with black text |
| Black | `#000000` | The machine's own screen |
| Light red | `#FF5555` | A failed attempt |
| Light green | `#55FF55` | Passed proof of life, used nowhere else |

Check the contrast of every pair. Never show a result by colour alone.

## Type

A DOS-style bitmap font with an open licence for labels and numbers. One readable sans-serif for the story and for long text. Keep both in the repo.

## Pages

1. **Home.** The disk, whose it was, and the program running. One button: "Use it".
2. **Repair.** The screen on the left. On the right, attempts stack up like tags: number, what was seen, what changed, result. A rollback visibly rewinds the screen.
3. **The machine.** Full-size screen, keyboard help, "your work is saved", and a print tray.
4. **Shelf.** Freeware programs that visitors can open with no sign-in.
5. **Proof.** For any claim, the exact keys typed, the random word, and the screens before and after the restart.
6. **Owner.** Bring a disk, tell the story, start a repair. Signed in.

## The moment to polish most

Three failures, each rolling back faster than the last. Then a pause. Then the old program's first screen. No confetti. Hold it for two seconds.

## Must hold

- Works with a keyboard alone, and with a phone's on-screen keyboard
- Screen text is available to screen readers, since we already have the exact text
- "Reduce motion" removes the rewinding effect
- Nothing flashes more than three times a second
- Every page has loading, empty and error states
- No AI-style filler copy. Say what happened
