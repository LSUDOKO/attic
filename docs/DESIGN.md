# Design

## Direction

Two worlds, and the contrast between them is the point.

- **The old computer.** Real pixels from the real program, large, never blurred. It stands in a computer that we draw ourselves, never in a stock CRT picture.
- **The person.** Whose disk it was, in their words, set plainly and warmly.

Everything around the screen borrows from DOS text mode: a grid of 8 × 16 cells, double-line borders, and the 16 VGA colours. It should feel like the setup program of a good 1994 application, made by someone with taste today.

## Colour

Use the real VGA text colours for the page and everything on it. The old computer's case has its own beiges and greys. The boxes on the shelf also use magenta `#AA00AA`, cyan `#00AAAA` and brown `#AA5500`, which are VGA text colours too.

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

## Depth and motion (changed on December 27, 2026 at the owner's request)

The owner asked for a 3D look that visitors can play with. Before that, this file allowed no depth and almost no motion.

What is now allowed:

- **An old computer in 3D** around the hero program and the live one, drawn in CSS by `src/web/Computer.tsx`. Gradients, shadows and rounded corners belong to it and to nothing else on the page, except the shading on the shelf's boxes.
- **It leans** a few degrees towards a mouse, and goes straight again when the mouse leaves.
- **One warm-up** on the start page: the light, a line of light, then the picture. Once per visit to the page.
- **Boxes on a shelf** that lift and turn when a visitor points at them or reaches them with the keyboard.
- **Parts of the start page** swing into place once, when a visitor gets to them.
- **Two lights.** The power light shows the connection, and the drive light blinks twice when work is saved. The words on the page say the same.

What still holds:

- The front of the computer lies flat on the page, so every pixel of the old program is as sharp as without the case. While a mouse is over a live screen, the case does not lean.
- The case never makes a live screen smaller. Where it would, on phones and in the full window, it is left out.
- Only a faint reflection and scan lines may lie over the picture. They are gone when the case is.
- Text is never faded in. It can be read before, during and after a movement.
- Nothing else moves by itself.
- All GSAP code is in `src/web/motion.ts`, and nothing there runs for a visitor who asked for less motion.

## Type

A DOS-style bitmap font with an open licence for labels and numbers. One readable sans-serif for the story and for long text. Keep both in the repo.

## Pages

1. **Home.** The disk, whose it was, and the program running. One button: "Use it".
2. **Repair.** The screen on the left. On the right, attempts stack up like tags: number, what was seen, what changed, result. A rollback visibly rewinds the screen.
3. **The machine.** Full-size screen, keyboard help, "your work is saved", and a print tray.
4. **Shelf.** Boxes on a board. Freeware programs that visitors can open with no sign-in.
5. **Proof.** For any claim, the exact keys typed, the random word, and the screens before and after the restart.
6. **Owner.** Bring a disk, tell the story, start a repair. Signed in.

## The moment to polish most

Three failures, each rolling back faster than the last. Then a pause. Then the old program's first screen. No confetti. Hold it for two seconds.

## Must hold

- Works with a keyboard alone, and with a phone's on-screen keyboard
- Screen text is available to screen readers, since we already have the exact text
- "Reduce motion" removes every movement: the rewinding effect, the leaning case, the warm-up, the lifting boxes and the parts that swing in
- Nothing flashes more than three times a second
- Every page has loading, empty and error states
- No AI-style filler copy. Say what happened
