/** Reads a DOS text screen exactly, by comparing each 8 x 16 cell with pictures of all 256 characters. */

export type Picture = { data: ArrayLike<number>; width: number; height: number };
export type Glyphs = ReadonlyMap<string, string>;

const COLUMNS = 80;
const ROWS = 25;
const CELL_WIDTH = 8;
const CELL_HEIGHT = 16;
const FIRST_PRINTABLE = 32;
const LAST_PRINTABLE = 126;

// mov ax,3 / int 10h            80 x 25 text mode
// mov ax,B800h / mov es,ax      point at screen memory
// xor di,di / xor cx,cx
// next: mov al,cl / mov ah,7 / stosw / inc cx / cmp cx,256 / jne next
// mov ah,1 / mov cx,2607h / int 10h   hide the cursor
// xor ax,ax / int 16h           wait for a key
// mov ax,3 / int 10h / ret      clear the screen and leave
export const GLYPH_PROGRAM = new Uint8Array([
  0xb8, 0x03, 0x00, 0xcd, 0x10, 0xb8, 0x00, 0xb8, 0x8e, 0xc0, 0x31, 0xff, 0x31, 0xc9, 0x88, 0xc8, 0xb4, 0x07, 0xab,
  0x41, 0x81, 0xf9, 0x00, 0x01, 0x75, 0xf4, 0xb4, 0x01, 0xb9, 0x07, 0x26, 0xcd, 0x10, 0x31, 0xc0, 0xcd, 0x16, 0xb8,
  0x03, 0x00, 0xcd, 0x10, 0xc3,
]);

/** Learns every character from the screen GLYPH_PROGRAM draws. Returns null until that screen is complete. */
export function learnGlyphs(picture: Picture): Glyphs | null {
  if (!isStandardText(picture)) return null;
  const glyphs = new Map<string, string>();
  const add = (code: number) => {
    const pattern = cellPattern(picture, code % COLUMNS, Math.floor(code / COLUMNS));
    if (!glyphs.has(pattern)) glyphs.set(pattern, printable(code));
  };
  // Printable characters go first, so a shared pattern is read as the ordinary character.
  for (let code = FIRST_PRINTABLE; code <= LAST_PRINTABLE; code++) add(code);
  if (glyphs.size !== LAST_PRINTABLE - FIRST_PRINTABLE + 1) return null;
  for (let code = 0; code < 256; code++) add(code);
  return glyphs;
}

export function readText(picture: Picture, glyphs: Glyphs): string | null {
  if (!isStandardText(picture)) return null;
  const lines: string[] = [];
  for (let row = 0; row < ROWS; row++) {
    let line = "";
    for (let column = 0; column < COLUMNS; column++) {
      const pattern = cellPattern(picture, column, row);
      const char = glyphs.get(pattern) ?? glyphs.get(invert(pattern));
      // The blinking cursor covers one cell and matches nothing, so mark it instead of failing.
      line += char ?? "\ufffd";
    }
    lines.push(line.trimEnd());
  }
  return lines.join("\n");
}

function isStandardText(picture: Picture): boolean {
  return picture.width === COLUMNS * CELL_WIDTH && picture.height === ROWS * CELL_HEIGHT;
}

function printable(code: number): string {
  if (code >= FIRST_PRINTABLE && code <= LAST_PRINTABLE) return String.fromCharCode(code);
  return "\u00b7";
}

/** One character per pixel: "0" for the colour of the cell's first pixel, "1" for any other colour. */
function cellPattern(picture: Picture, column: number, row: number): string {
  let pattern = "";
  let background = -1;
  for (let y = 0; y < CELL_HEIGHT; y++) {
    for (let x = 0; x < CELL_WIDTH; x++) {
      const i = ((row * CELL_HEIGHT + y) * picture.width + column * CELL_WIDTH + x) * 4;
      const colour = (picture.data[i]! << 16) | (picture.data[i + 1]! << 8) | picture.data[i + 2]!;
      if (background < 0) background = colour;
      pattern += colour === background ? "0" : "1";
    }
  }
  return pattern;
}

function invert(pattern: string): string {
  return pattern.replace(/[01]/g, (pixel) => (pixel === "0" ? "1" : "0"));
}
