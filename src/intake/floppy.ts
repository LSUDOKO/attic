import { type Budget, type RawFile, Refused } from "./limits";

const ENTRY_SIZE = 32;
const DELETED = 0xe5;
const VOLUME_LABEL = 0x08;
const FOLDER = 0x10;
const MAX_DEPTH = 8;

/** Sizes for disks from before DOS wrote its own description of the disk: bytes -> [sectors per cluster, FAT sectors, root entries]. */
const OLD_DISKS: Record<number, [number, number, number]> = {
  163840: [1, 1, 64],
  184320: [1, 2, 64],
  327680: [2, 1, 112],
  368640: [2, 2, 112],
};

type Layout = { cluster: number; fatStart: number; rootStart: number; rootEntries: number; dataStart: number; clusters: number };

export const isFloppy = (data: Uint8Array) => layoutOf(data) !== null;

export function readFloppy(data: Uint8Array, budget: Budget): RawFile[] {
  const layout = layoutOf(data);
  if (!layout) throw new Refused("This disk image isn't a DOS disk that Attic can read.");
  const view = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const wide = layout.clusters >= 4085;
  const next = (cluster: number) => {
    if (wide) return view.readUInt16LE(layout.fatStart + cluster * 2);
    const pair = view.readUInt16LE(layout.fatStart + Math.floor(cluster * 1.5));
    return cluster & 1 ? pair >> 4 : pair & 0xfff;
  };

  const chain = (first: number, size?: number): Uint8Array => {
    const parts: Uint8Array[] = [];
    const seen = new Set<number>();
    let length = 0;
    for (let c = first; c >= 2 && c < layout.clusters + 2 && (size === undefined || length < size); c = next(c)) {
      if (seen.has(c)) throw new Refused("This disk image is damaged: a file loops back on itself.");
      seen.add(c);
      const start = layout.dataStart + (c - 2) * layout.cluster;
      parts.push(view.subarray(start, start + layout.cluster));
      length += layout.cluster;
    }
    const all = new Uint8Array(Buffer.concat(parts));
    if (size !== undefined && all.length < size) throw new Refused("This disk image is damaged: a file is cut short.");
    return size === undefined ? all : all.slice(0, size);
  };

  const files: RawFile[] = [];
  const visit = (listing: Uint8Array, parent: string, depth: number) => {
    if (depth > MAX_DEPTH) throw new Refused("This disk image has too many folders inside each other.");
    const rows = Buffer.from(listing.buffer, listing.byteOffset, listing.byteLength);
    for (let at = 0; at + ENTRY_SIZE <= rows.length && rows[at] !== 0; at += ENTRY_SIZE) {
      const kind = rows[at + 11]!;
      // Long file names from Windows 95 also carry the volume label bit, so this skips both.
      if (rows[at] === DELETED || rows[at] === 0x2e || kind & VOLUME_LABEL) continue;
      const name = rows.toString("latin1", at, at + 8).trimEnd().replace(/^\x05/, "\xe5");
      const extension = rows.toString("latin1", at + 8, at + 11).trimEnd();
      const path = parent + name + (extension ? `.${extension}` : "");
      const first = rows.readUInt16LE(at + 26);
      if (kind & FOLDER) {
        visit(chain(first), `${path}/`, depth + 1);
        continue;
      }
      const size = rows.readUInt32LE(at + 28);
      budget.take(size);
      files.push({ path, contents: chain(first, size) });
    }
  };
  visit(data.subarray(layout.rootStart, layout.rootStart + layout.rootEntries * ENTRY_SIZE), "", 0);
  return files;
}

function layoutOf(data: Uint8Array): Layout | null {
  if (data.length < 160 * 1024) return null;
  const view = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  let sector = view.readUInt16LE(11);
  let perCluster = view.readUInt8(13);
  let reserved = view.readUInt16LE(14);
  let fats = view.readUInt8(16);
  let rootEntries = view.readUInt16LE(17);
  let sectors = view.readUInt16LE(19) || view.readUInt32LE(32);
  let fatSectors = view.readUInt16LE(22);
  const described = [512, 1024, 2048].includes(sector) && perCluster > 0 && (perCluster & (perCluster - 1)) === 0
    && reserved > 0 && (fats === 1 || fats === 2) && rootEntries > 0 && fatSectors > 0 && sectors > 0;
  if (!described) {
    const old = OLD_DISKS[data.length];
    // Every such disk starts its file table with a media byte from F8 to FF, then two FF bytes.
    if (!old || view[512]! < 0xf8 || view[513] !== 0xff || view[514] !== 0xff) return null;
    [sector, reserved, fats, sectors] = [512, 1, 2, data.length / 512];
    [perCluster, fatSectors, rootEntries] = old;
  }
  const rootStart = (reserved + fats * fatSectors) * sector;
  const dataStart = rootStart + Math.ceil((rootEntries * ENTRY_SIZE) / sector) * sector;
  if (dataStart >= data.length) return null;
  const cluster = perCluster * sector;
  return { cluster, fatStart: reserved * sector, rootStart, rootEntries, dataStart, clusters: Math.floor((sectors * sector - dataStart) / cluster) };
}
