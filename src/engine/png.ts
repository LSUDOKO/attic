import { deflateSync } from "node:zlib";
import type { Picture } from "./screen";

/** Packs a screen as a PNG. DOS screens have few colours, so a palette keeps most of them under 5 KB. */
export function encodePng({ data, width, height }: Picture): Uint8Array {
  const palette = new Map<number, number>();
  const indexed = new Uint8Array((width + 1) * height);
  const rgb = () => {
    const rows = new Uint8Array((width * 3 + 1) * height);
    for (let p = 0, out = 0; p < width * height; p++) {
      if (p % width === 0) out++;
      for (let c = 0; c < 3; c++) rows[out++] = data[p * 4 + c]!;
    }
    return rows;
  };
  for (let p = 0, out = 0; p < width * height; p++) {
    if (p % width === 0) out++;
    const colour = (data[p * 4]! << 16) | (data[p * 4 + 1]! << 8) | data[p * 4 + 2]!;
    let index = palette.get(colour);
    if (index === undefined) palette.set(colour, (index = palette.size));
    if (index > 255) return file(width, height, 2, null, rgb());
    indexed[out++] = index;
  }
  return file(width, height, 3, Uint8Array.from([...palette.keys()].flatMap((c) => [c >> 16, (c >> 8) & 255, c & 255])), indexed);
}

function file(width: number, height: number, colourType: number, palette: Uint8Array | null, rows: Uint8Array): Uint8Array {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, colourType, 0, 0, 0], 8);
  return Buffer.concat([
    Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    ...(palette ? [chunk("PLTE", palette)] : []),
    chunk("IDAT", deflateSync(rows, { level: 3 })),
    chunk("IEND", new Uint8Array()),
  ]);
}

function chunk(type: string, body: Uint8Array): Buffer {
  const named = Buffer.concat([Buffer.from(type, "latin1"), body]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(body.length);
  const check = Buffer.alloc(4);
  check.writeUInt32BE(Bun.hash.crc32(named) >>> 0);
  return Buffer.concat([size, named, check]);
}
