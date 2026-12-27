/** Reads a DOS screen exactly, by comparing each character cell with the emulator's own built-in fonts. */

export type Picture = { data: ArrayLike<number>; width: number; height: number };

// Written by fonts.asm: 256 characters at 8 x 8 pixels, then 8 x 14, then 8 x 16. One byte is one row.
// After them come the characters a VGA card draws differently in 9-dot mode, at 14 and 16 rows.
const FONT_FILE = new Uint8Array(await Bun.file(new URL("./fonts.bin", import.meta.url)).arrayBuffer());
const FONT_HEIGHTS = [8, 14, 16] as const;
type FontHeight = (typeof FONT_HEIGHTS)[number];

export const CP437 =
  " ☺☻♥♦♣♠•◘○◙♂♀♪♫☼►◄↕‼¶§▬↨↑↓→←∟↔▲▼ !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~⌂" +
  "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ";
const UNREADABLE = "\ufffd";

const MAX_UNREADABLE = 0.1;

/**
 * Two looks at a text screen as one, where each shows what the other hides. Null when they differ in any other way.
 * A cursor as tall as the letter reads as an empty cell, so one such cell may be `empty` in one of them.
 */
export function combined(a: string, b: string, empty: 0 | 1 = 0): string | null {
  const [first, second] = [a.split("\n"), b.split("\n")];
  if (first.length !== second.length) return null;
  let left = empty;
  const rows = first.map((row, i) => {
    let both = "";
    for (let column = 0; column < Math.max(row.length, second[i]!.length); column++) {
      const [was = " ", is = " "] = [row[column], second[i]![column]];
      if (was !== is && was !== UNREADABLE && is !== UNREADABLE && ((was !== " " && is !== " ") || left-- <= 0)) return null;
      both += was === UNREADABLE || (was === " " && is !== UNREADABLE) ? is : was;
    }
    return both;
  });
  return rows.includes(null) ? null : rows.join("\n");
}

// The cursor can cover up to this many rows at the bottom of a cell.
const CURSOR_ROWS = 3;
const TEXT_ROWS = new Set([25, 28, 30, 34, 43, 50, 60]);

const NINE_DOT_START = { 8: null, 14: 256 * 38, 16: 256 * 38 + 20 * 15 + 1 } as const;
const GLYPHS: Record<8 | 9, Record<FontHeight, Map<string, string>>> = {
  8: { 8: loadFont(8), 14: loadFont(14), 16: loadFont(16) },
  9: { 8: loadFont(8), 14: loadFont(14, NINE_DOT_START[14]), 16: loadFont(16, NINE_DOT_START[16]) },
};

type Layout = { columns: number; rows: number; font: FontHeight; cellWidth: 8 | 9; scaleX: number; scaleY: number };

/** The text on screen, or null when too much of it is not text. The blinking cursor shows as one unreadable cell. */
export function readText(picture: Picture): string | null {
  let best: { text: string; unreadable: number } | null = null;
  for (const layout of layoutsFor(picture.width, picture.height)) {
    const read = readLayout(picture, layout, best?.unreadable ?? Infinity);
    if (read && (!best || read.unreadable < best.unreadable)) best = read;
    if (best?.unreadable === 0) break;
  }
  return best?.text ?? null;
}

function layoutsFor(width: number, height: number): Layout[] {
  const cellWidth = width % 9 === 0 ? 9 : 8;
  const layouts: Layout[] = [];
  for (const font of [16, 14, 8] as const) {
    for (const scaleY of [1, 2]) {
      for (const scaleX of [1, 2]) {
        const columns = width / (cellWidth * scaleX);
        const rows = Math.floor(height / (font * scaleY));
        if ((columns === 80 || columns === 40) && TEXT_ROWS.has(rows)) layouts.push({ columns, rows, font, cellWidth, scaleX, scaleY });
      }
    }
  }
  return layouts;
}

function readLayout(picture: Picture, layout: Layout, giveUpAt: number): { text: string; unreadable: number } | null {
  const glyphs = GLYPHS[layout.cellWidth][layout.font];
  const limit = Math.min(layout.columns * layout.rows * MAX_UNREADABLE, giveUpAt);
  const lines: string[] = [];
  let unreadable = 0;
  for (let row = 0; row < layout.rows; row++) {
    let line = "";
    for (let column = 0; column < layout.columns; column++) {
      const pixels = cellRows(picture, layout, column, row);
      const char = pixels && (glyphs.get(key(pixels)) ?? underCursor(pixels));
      if (!char && ++unreadable > limit) return null;
      line += char ?? UNREADABLE;
    }
    lines.push(line.trimEnd());
  }
  return { text: lines.join("\n"), unreadable };
}

/** One byte per row, where 1 is any pixel unlike the cell's first. Null when the cell has more than two colours. */
function cellRows(picture: Picture, { font, cellWidth, scaleX, scaleY }: Layout, column: number, row: number): number[] | null {
  const rows: number[] = [];
  let background = -1;
  let ink = -1;
  for (let y = 0; y < font; y++) {
    let bits = 0;
    let i = ((row * font + y) * scaleY * picture.width + column * cellWidth * scaleX) * 4;
    for (let x = 0; x < 8; x++, i += 4 * scaleX) {
      const colour = (picture.data[i]! << 16) | (picture.data[i + 1]! << 8) | picture.data[i + 2]!;
      bits <<= 1;
      if (background < 0) background = colour;
      if (colour === background) continue;
      if (ink < 0) ink = colour;
      if (colour !== ink) return null;
      bits |= 1;
    }
    rows.push(bits);
  }
  return rows;
}

function key(rows: number[]): string {
  return String.fromCharCode(...rows);
}

function underCursor(rows: number[]): string | undefined {
  return rows.slice(0, -CURSOR_ROWS).every((bits) => bits === 0) ? " " : undefined;
}

function loadFont(height: FontHeight, replacements?: number): Map<string, string> {
  const start = FONT_HEIGHTS.slice(0, FONT_HEIGHTS.indexOf(height)).reduce((sum, h) => sum + h * 256, 0);
  const at = new Map(Array.from({ length: 256 }, (_, code) => [code, start + code * height]));
  for (let i = replacements; i !== undefined && FONT_FILE[i]; i += height + 1) at.set(FONT_FILE[i]!, i + 1);
  const glyphs = new Map<string, string>();
  const add = (code: number) => {
    const rows = [...FONT_FILE.subarray(at.get(code)!, at.get(code)! + height)];
    // A cell is compared with its own first pixel, so a character and its inverse look the same.
    const normal = rows[0]! & 0x80 ? rows.map((bits) => bits ^ 0xff) : rows;
    if (!glyphs.has(key(normal))) glyphs.set(key(normal), CP437[code]!);
  };
  // Ordinary characters go first, so a shared pattern is read as the ordinary one.
  for (let code = 32; code < 127; code++) add(code);
  for (let code = 0; code < 256; code++) add(code);
  return glyphs;
}
