import { inflateRawSync } from "node:zlib";
import { type Budget, type RawFile, Refused } from "./limits";

const END = 0x06054b50;
const ENTRY = 0x02014b50;
const LOCAL = 0x04034b50;
const UNIX = 3;
const FILE_TYPE = 0o170000;
const REGULAR = 0o100000;
const FOLDER = 0o040000;

export const isZip = (data: Uint8Array) => data[0] === 0x50 && data[1] === 0x4b && data[2] === 3 && data[3] === 4;

export function readZip(data: Uint8Array, budget: Budget): RawFile[] {
  try {
    return entries(data, budget);
  } catch (error) {
    if (error instanceof Refused) throw error;
    throw new Refused("This zip file is damaged.");
  }
}

function entries(data: Uint8Array, budget: Budget): RawFile[] {
  const view = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const end = view.lastIndexOf(Uint8Array.from([0x50, 0x4b, 5, 6]));
  if (end < 0 || view.readUInt32LE(end) !== END) throw new Refused("This zip file is damaged.");
  const files: RawFile[] = [];
  let at = view.readUInt32LE(end + 16);
  for (let left = view.readUInt16LE(end + 10); left > 0; left--) {
    if (view.readUInt32LE(at) !== ENTRY) throw new Refused("This zip file is damaged.");
    const madeBy = view.readUInt8(at + 5);
    const flags = view.readUInt16LE(at + 8);
    const method = view.readUInt16LE(at + 10);
    const crc = view.readUInt32LE(at + 16);
    const packedSize = view.readUInt32LE(at + 20);
    const [nameSize, extraSize, commentSize] = [28, 30, 32].map((offset) => view.readUInt16LE(at + offset)) as [number, number, number];
    const mode = madeBy === UNIX ? view.readUInt16LE(at + 40) & FILE_TYPE : 0;
    const local = view.readUInt32LE(at + 42);
    const path = view.toString("latin1", at + 46, at + 46 + nameSize);
    at += 46 + nameSize + extraSize + commentSize;

    if (mode !== 0 && mode !== REGULAR && mode !== FOLDER) throw new Refused(`This zip holds a link, which isn't allowed: ${path}`);
    if (path.endsWith("/")) continue;
    if (flags & 1) throw new Refused("This zip has a password. Unlock it first.");
    if (view.readUInt32LE(local) !== LOCAL) throw new Refused("This zip file is damaged.");
    const start = local + 30 + view.readUInt16LE(local + 26) + view.readUInt16LE(local + 28);
    const packed = view.subarray(start, start + packedSize);
    if (packed.length !== packedSize) throw new Refused("This zip file is damaged.");
    const contents = unpack(path, method, packed, budget.bytesLeft);
    budget.take(contents.length);
    if (Bun.hash.crc32(contents) >>> 0 !== crc) throw new Refused(`This zip file is damaged: ${path}`);
    files.push({ path, contents });
  }
  return files;
}

function unpack(path: string, method: number, packed: Uint8Array, bytesLeft: number): Uint8Array {
  if (method === 0) return Uint8Array.from(packed);
  if (method !== 8) throw new Refused(`${path} was packed by a very old zip program. Unpack it on your computer and upload the folder.`);
  try {
    return new Uint8Array(inflateRawSync(packed, { maxOutputLength: Math.max(1, bytesLeft + 1) }));
  } catch (error) {
    if ((error as { code?: string }).code === "ERR_BUFFER_TOO_LARGE") throw new Refused("The files in this zip are too big when unpacked.");
    throw error;
  }
}
