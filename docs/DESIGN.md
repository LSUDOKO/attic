# Design

Changed on January 1, 2027, at the owner's request. Before that, every page looked like a DOS setup program.

## The idea

Attics have moths, and moths eat holes. Ours mends them. **Mothilda** is a knitted moth who lives in the attic and repairs old programs. Everything around her is wool, and the old computer in the middle is not.

- **Wool outside.** Walls, bands, patches and the big heading are knitted.
- **The old computer inside.** Its screen is the real one: real pixels, never blurred on the pages where you use it.

One thing joins the two: **a pixel is a stitch**. The heading is knitted from the emulator's own 8 x 16 letters. A program's square is knitted from its real screen, one stitch for each 8 x 8 pixels.

## The knitting tells the truth

`src/web/stitches.ts` draws stitches, and `src/web/Knit.tsx` decides what they show. Nothing there is made up.

| What you see | What it means |
|---|---|
| A square that grows | The program got further, and the attempt was kept |
| Rows pulled out again | The attempt was rolled back |
| A word stitched across | The random word that was saved and found again |
| A hole in a patch | The program didn't start. A small hole means that it only started |
| A heart in a patch | It was proved to save |

## Colour

| Name | Hex | Use |
|---|---|---|
| Night, indigo, violet, periwinkle | `#160D3A` `#2B1A72` `#5638C9` `#8F8CFF` | The wall, from top to bottom. The colours are mixed by stitches, as knitters do it |
| Snow | `#FBFAFF` | Reading |
| Berry | `#C2183C` | The sweater, and the thing that is on |
| Mustard | `#FFC145` | The button to press now, and patches |

The VGA colours belong to old screens and to the small black result labels. Nowhere else.

## Type

- **Attic VGA**, the emulator's own letters: knitted headings, keys, old screens, result labels.
- **Bagel Fat One**: all other headings. It is as round as wool.
- **Atkinson Hyperlegible**: everything that is read.

## Motion

- The first wall knits itself once, in under a second.
- The sweater of 30 programs mends itself once when a visitor gets to it: ordinary settings, known fixes, a model. Any press ends that.
- A square moves only when somebody plays a repair.
- The computer leans a few degrees towards a mouse, never while the mouse is over a live screen.
- All of it is off for a visitor who asked for less motion. Then every page shows its last state at once.

## Must hold

- Every heading, patch and square has its words for screen readers. The wool is a picture of something that is also written
- Never a result by colour alone
- Works with a keyboard alone, and with a phone's on-screen keyboard
- No page opens a connection or asks again and again while nobody does anything. The Sprite has to fall asleep
- Nothing flashes more than three times a second
- Every page has loading, empty and error states
- Short, plain sentences. Say what happened

## Pictures

Mothilda, the computer in its sweater, the disk and the box were made with an image model for this project. They hold no letters, and nothing on a page depends on them.
