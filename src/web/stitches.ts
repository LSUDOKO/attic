import { GLYPHS } from "./glyphs";

/** Knitting: pictures made of stitches. One pixel of the old computer is one stitch, in its letters and in its screens. */

export const WOOL = {
  night: "#160d3a", indigo: "#2b1a72", violet: "#5638c9", peri: "#8f8cff", frost: "#dcdbff", snow: "#fbfaff",
  berry: "#c2183c", wine: "#7d0f34", mustard: "#ffc145", pine: "#1c7a63", vga: "#0000aa",
} as const;

/** The colour of each stitch, or null where there is none. */
export type Chart = { cols: number; rows: number; at(x: number, y: number): string | null };
export type Cell = { w: number; h: number };

const sprites = new Map<string, HTMLCanvasElement>();
const SHADES = [-0.05, 0, 0.05];

/** One stitch is a V: two strands that lean on each other. Drawn once for each colour and size. */
function stitch(colour: string, { w, h }: Cell, density: number, shade: number): HTMLCanvasElement {
  const name = `${colour} ${w} ${h} ${density} ${shade}`;
  const known = sprites.get(name);
  if (known) return known;
  const sprite = document.createElement("canvas");
  sprite.width = Math.ceil(w * density);
  sprite.height = Math.ceil(h * 1.9 * density);
  const ink = sprite.getContext("2d")!;
  ink.scale(density, density);
  for (const side of [-1, 1]) {
    ink.save();
    ink.translate(w / 2 + (side * w) / 4, h * 0.86);
    ink.rotate(side * 0.5);
    const strand = ink.createLinearGradient(-w * 0.28, 0, w * 0.28, 0);
    strand.addColorStop(0, mix(colour, "#000000", 0.34 - shade));
    strand.addColorStop(0.45, mix(colour, "#ffffff", 0.16 + shade));
    strand.addColorStop(1, mix(colour, "#000000", 0.26 - shade));
    ink.fillStyle = strand;
    ink.beginPath();
    ink.ellipse(0, 0, w * 0.29, h * 0.84, 0, 0, Math.PI * 2);
    ink.fill();
    ink.restore();
  }
  sprites.set(name, sprite);
  return sprite;
}

function mix(colour: string, other: string, part: number): string {
  const read = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [a, b] = [read(colour), read(other)];
  return `rgb(${a.map((value, i) => Math.round(value + (b[i]! - value) * Math.min(1, Math.max(0, part)))).join(" ")})`;
}

const grain = (x: number, y: number) => ((x * 73_856_093) ^ (y * 19_349_663)) >>> 0;

/** Makes a canvas as big as the chart, for this screen's density. */
export function prepare(canvas: HTMLCanvasElement, { cols, rows }: Chart, cell: Cell): CanvasRenderingContext2D {
  const density = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(cols * cell.w * density);
  canvas.height = Math.round(rows * cell.h * density);
  const ink = canvas.getContext("2d")!;
  ink.scale(density, density);
  return ink;
}

/** Knits the rows from `first` up to, and not with, `end`. */
export function knitRows(ink: CanvasRenderingContext2D, chart: Chart, cell: Cell, first = 0, end = chart.rows): void {
  const density = Math.min(2, devicePixelRatio || 1);
  for (let y = first; y < end; y++) {
    for (let x = 0; x < chart.cols; x++) {
      const colour = chart.at(x, y);
      if (!colour) continue;
      ink.fillStyle = mix(colour, "#000000", 0.5);
      ink.fillRect(x * cell.w, y * cell.h, cell.w + 0.5, cell.h + 0.5);
    }
    for (let x = 0; x < chart.cols; x++) {
      const colour = chart.at(x, y);
      if (colour) ink.drawImage(stitch(colour, cell, density, SHADES[grain(x, y) % 3]!), x * cell.w, (y - 0.45) * cell.h, cell.w, cell.h * 1.9);
    }
  }
}

/** True where a letter of the old computer has a pixel. */
export function letterAt(text: string, x: number, y: number): boolean {
  const code = text.charCodeAt(x >> 3) - 32;
  return y >= 0 && y < 16 && code >= 0 && code < 95 && Boolean((GLYPHS[code * 16 + y]! >> (7 - (x & 7))) & 1);
}

/** Breaks a text into lines of at most `letters` letters, between words. */
export function wrap(text: string, letters: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= letters) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Goes from one colour to the next as knitters do: by mixing stitches, not by mixing dye. */
export function blend(stops: readonly string[], part: number, x: number, y: number): string {
  const place = Math.min(0.9999, Math.max(0, part)) * (stops.length - 1);
  const at = Math.floor(place);
  return stops[place - at > (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16 ? at + 1 : at]!;
}

/** Small pictures for the wool, drawn as knitters write them down. */
export const MOTIFS = {
  flake: ["......#......", "....#.#.#....", ".....###.....", ".#....#....#.", "..#.#.#.#.#..", ".#.#.###.#.#.", "#######.#####", ".#.#.###.#.#.", "..#.#.#.#.#..", ".#....#....#.", ".....###.....", "....#.#.#....", "......#......"],
  floppy: ["###########.", "##.......###", "##.......#.#", "##.......#.#", "##.......###", "############", "############", "##........##", "##.######.##", "##........##", "##.####...##", "############"],
  moth: [".....#...#.....", "......#.#......", "###....#....###", "#####.###.#####", "##.#######.#.##", ".####.###.####.", "..####.#.####..", "...##.###.##...", "...#.#.#.#.#...", "......###......", ".......#......."],
  tree: [".....#.....", "....###....", "...#####...", "....###....", "...#####...", "..#######..", "...#####...", "..#######..", ".#########.", "###########", ".....#.....", ".....#....."],
  heart: [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."],
} as const;
export type Motif = keyof typeof MOTIFS;
export const inMotif = (name: Motif, x: number, y: number) => MOTIFS[name][y]?.[x] === "#";

/** A band of a Nordic sweater, 23 stitches high: zigzags, dots and a row of pictures. */
export const BAND = 23;
export function band(x: number, y: number, motif: Motif, ground: string, lines: string, dots: string): string {
  const wave = (at: number) => Math.abs(((at % 8) + 8) % 8 - 4);
  if (y === 0 || y === BAND - 1) return dots;
  if (y < 5) return 4 - wave(x) === y - 0 ? lines : ground;
  if (y > BAND - 6) return wave(x) === y - (BAND - 6) ? lines : ground;
  const picture = MOTIFS[motif];
  const width = picture[0]!.length + 5;
  const top = 5 + Math.floor((BAND - 10 - picture.length) / 2);
  return inMotif(motif, ((x % width) + width) % width, y - top) ? lines : ground;
}

/** The wool that stands in for each colour of the old screens. */
const YARN: Record<string, string> = {
  "#000000": "#221a3f", "#0000aa": "#2a35c9", "#00aa00": "#2c8a62", "#00aaaa": "#35a3b5", "#aa0000": "#b81f35", "#aa00aa": "#8b2fa8", "#aa5500": "#b06a26", "#aaaaaa": "#c6c2ee",
  "#555555": "#6a638f", "#5555ff": "#8f8cff", "#55ff55": "#8fdc9b", "#55ffff": "#9be4ee", "#ff5555": "#f0667a", "#ff55ff": "#f093e0", "#ffff55": "#ffd765", "#ffffff": "#fbfaff",
};

/** The old screen as a chart, one stitch for each block of 8 x 8 pixels. The colour that isn't the background wins when there is enough of it. */
export async function chartOf(src: string): Promise<Chart> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const [cols, rows] = [80, 50];
  const small = document.createElement("canvas");
  small.width = cols * 8;
  small.height = rows * 8;
  const ink = small.getContext("2d", { willReadFrequently: true })!;
  ink.imageSmoothingEnabled = false;
  ink.drawImage(image, 0, 0, small.width, small.height);
  const { data } = ink.getImageData(0, 0, small.width, small.height);
  const colours: string[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const seen = new Map<number, number>();
    for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++) {
      const at = ((y * 8 + dy) * small.width + x * 8 + dx) * 4;
      const colour = (data[at]! << 16) | (data[at + 1]! << 8) | data[at + 2]!;
      seen.set(colour, (seen.get(colour) ?? 0) + 1);
    }
    const [most, next] = [...seen].sort((a, b) => b[1] - a[1]);
    colours.push(`#${(next && next[1] >= 14 ? next : most!)[0].toString(16).padStart(6, "0")}`);
  }
  return { cols, rows, at: (x, y) => YARN[colours[y * cols + x]!] ?? colours[y * cols + x]! };
}
