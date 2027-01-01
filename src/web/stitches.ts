
/** Knitting: pictures made of stitches. One pixel of the old computer is one stitch, in its letters and in its screens. */

export const WOOL = {
  night: "#2a0d1f", plum: "#54102f", berry: "#c8193c", wine: "#7d0f2c", rose: "#f2a0a4", blush: "#ffe4dc", snow: "#fffaf4", mustard: "#ffbf3f", pine: "#17604d",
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

/** A word as a chart of at most `cols` stitches wide and `rows` high, in the letters of the headings. */
export async function lettering(text: string, cols: number, rows: number): Promise<(x: number, y: number) => boolean> {
  const font = (size: number) => `${size}px "Bagel Fat One"`;
  await document.fonts.load(font(rows), text);
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [cols, rows];
  const ink = canvas.getContext("2d", { willReadFrequently: true })!;
  ink.letterSpacing = "1px";
  let size = rows * 1.2;
  do ink.font = font(size -= 0.5); while (size > 6 && ink.measureText(text).width > cols);
  [ink.textAlign, ink.textBaseline] = ["center", "middle"];
  ink.fillText(text, cols / 2, rows / 2 + 0.5);
  const { data } = ink.getImageData(0, 0, cols, rows);
  return (x, y) => x >= 0 && y >= 0 && x < cols && y < rows && data[(y * cols + x) * 4 + 3]! > 110;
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

/** From the darkest to the lightest colour of an old screen: the warm colours that the site shows instead. */
export const TONES = [[0.165, 0.063, 0.125], [0.47, 0.1, 0.2], [0.88, 0.5, 0.26], [1, 0.84, 0.62], [1, 0.98, 0.957]] as const;
export const LIGHT = [0.3, 0.5, 0.2] as const;
const warm = new Map<number, string>();
function inWool(colour: number): string {
  const known = warm.get(colour);
  if (known) return known;
  const light = [16, 8, 0].reduce((sum, shift, i) => sum + (((colour >> shift) & 255) / 255) * LIGHT[i]!, 0) * (TONES.length - 1);
  const at = Math.min(TONES.length - 2, Math.floor(light));
  const made = `#${TONES[at]!.map((from, i) => Math.round((from + (TONES[at + 1]![i]! - from) * (light - at)) * 255).toString(16).padStart(2, "0")).join("")}`;
  warm.set(colour, made);
  return made;
}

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
    colours.push(inWool((next && next[1] >= 14 ? next : most!)[0]));
  }
  return { cols, rows, at: (x, y) => colours[y * cols + x]! };
}
