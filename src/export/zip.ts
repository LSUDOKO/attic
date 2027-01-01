import { deflateRawSync } from "node:zlib";
import type { Disk } from "../engine/disk";

// January 1, 1980, the first day a zip can hold. DOS dates are not kept on our disks.
const DATE = 0x21;
const DEFLATED = 8;

/** A disk as a .zip that any computer opens. Empty folders are in it, because one of them may be the whole repair. */
export function writeZip({ files, folders }: Disk): Uint8Array {
  const parts: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let at = 0;
  const entries = [...folders.map((path) => ({ path: `${path}/`, contents: new Uint8Array(0) })), ...files];
  for (const { path, contents } of entries) {
    const name = Buffer.from(path, "latin1");
    const packed = deflateRawSync(contents);
    // The part that is the same in both places: version, flags, method, time, date, checksum, sizes, name and extra field.
    const about = Buffer.alloc(26);
    about.writeUInt16LE(20, 0);
    about.writeUInt16LE(DEFLATED, 4);
    about.writeUInt16LE(DATE, 8);
    about.writeUInt32LE(Bun.hash.crc32(contents) >>> 0, 10);
    about.writeUInt32LE(packed.length, 14);
    about.writeUInt32LE(contents.length, 18);
    about.writeUInt16LE(name.length, 22);
    parts.push(Buffer.from("PK\x03\x04"), about, name, packed);
    // Comment size, disk number, two kinds of attributes, and where the file starts.
    const rest = Buffer.alloc(14);
    rest.writeUInt32LE(path.endsWith("/") ? 0x10 : 0, 6);
    rest.writeUInt32LE(at, 10);
    index.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), about, rest, name);
    at += 30 + name.length + packed.length;
  }
  const list = Buffer.concat(index);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(entries.length, 4);
  end.writeUInt16LE(entries.length, 6);
  end.writeUInt32LE(list.length, 8);
  end.writeUInt32LE(at, 12);
  return Buffer.concat([...parts, list, Buffer.from("PK\x05\x06"), end]);
}
