# Design

Changed on January 1, 2027, at the owner's request. Before that, every page looked like a DOS setup program. The blue screens and pixel letters are gone.

## The idea

Attics have moths, and moths eat holes. Ours mends them. **Mothilda** is a knitted moth who lives in the attic and repairs old programs. It is Christmas there, and she is darning a very ugly sweater.

**A pixel is a stitch.** A program's square is knitted from its real screen, one stitch for each 8 x 8 pixels. So the knitting can show what really happened.

## The knitting tells the truth

`src/web/stitches.ts` draws stitches, and `src/web/Knit.tsx` decides what they show. Nothing there is made up.

| What you see | What it means |
|---|---|
| A square that grows | The program got further, and the attempt was kept |
| Rows pulled out again | The attempt was rolled back |
| A word stitched across | The word that was saved and found again |
| A hole in a patch | The program didn't start. A small hole means that it only started |
| A heart in a patch | It was proved to save |

## Colour

| Name | Hex | Use |
|---|---|---|
| Night, plum | `#2A0D1F` `#54102F` | The attic at night, the foot of each page |
| Berry | `#C8193C` | The sweater, and the thing that is on |
| Mustard | `#FFBF3F` | The button to press now |
| Cream, snow | `#FFF0E0` `#FFFAF4` | Cloth and paper |
| Pine | `#17604D` | One band, and the result that was proved |

**No blue anywhere.** Old programs are often blue, so their screens are shown in five warm tones, from the darkest to the lightest (`TONES` in `src/web/stitches.ts`). Only the colours change. Every letter and line is the program's own, and "Original colours" on the page where you use a program brings the old ones back.

## Type

- **Bagel Fat One**: headings, and the words in the wool. It is as round as wool.
- **Atkinson Hyperlegible**: everything that is read.
- **Atkinson Hyperlegible Mono**: keys, file names and the box for your own word.

## Motion

- The sweater of 30 programs mends itself once when a visitor gets to it: ordinary settings, known fixes, a model. Any press ends that.
- Mothilda sews the start page together. She flies over each seam while the visitor scrolls, and her thread stays behind her needle. It is plain CSS on a scroll timeline, in `src/web/motion.css`, so it stops when the visitor stops.
- Patches are laid down a little crooked and come straight, pictures and the sweater swing, and the knitted bands slide. No text is hidden while something moves.
- When a page opens, she lands on it, and a little knitted snow falls on the start page. What starts by itself ends within five seconds.
- "Hide a word" throws the old computer away with its last screen on it. Hearts come out when the word is found.
- A square moves only when somebody plays a repair, or when a visitor's word comes back.
- The computer leans a few degrees towards a mouse, never while the mouse is over a live screen.
- All of it is off for a visitor who asked for less motion. Then every page shows its last state at once.

## Must hold

- Every patch and square has its words for screen readers. The wool is a picture of something that is also written
- Never a result by colour alone
- Works with a keyboard alone, and with a phone's on-screen keyboard
- No page opens a connection or asks again and again while nobody does anything. The Sprite has to fall asleep
- Nothing flashes more than three times a second
- Every page has loading, empty and error states
- Short, plain sentences. Say what happened

## Pictures

The attic, Mothilda, the disk and the box were made with an image model (ChatGPT) for this project. They hold no letters, and nothing on a page depends on them.
