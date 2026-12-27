import { CP437 } from "../engine/screen";
import { Refused } from "../intake";

type Field = { name: string; type: string; length: number };
// dBASE III to V and FoxPro, with and without a file for long notes.
const KINDS = new Set([0x03, 0x04, 0x05, 0x30, 0x31, 0x43, 0x83, 0x8b, 0xcb, 0xf5, 0xfb]);
const NOTES = new Set(["M", "G", "B", "P"]);

/** Bytes 0 and 32 to 255. The codes in between are controls, which have no place in a table. */
const letters = (bytes: Uint8Array) => Array.from(bytes, (byte) => (byte < 32 ? "" : byte < 127 ? String.fromCharCode(byte) : CP437[byte])).join("");

function fieldsOf(bytes: Uint8Array, header: number): Field[] {
  const fields: Field[] = [];
  for (let at = 32; at + 32 <= header && bytes[at] !== 0x0d; at += 32) {
    const name = letters(bytes.subarray(at, at + 11)).trim();
    const type = String.fromCharCode(bytes[at + 11]!);
    // Clipper keeps the high part of a long text's length where others keep the decimals.
    const length = bytes[at + 16]! + (type === "C" ? bytes[at + 17]! * 256 : 0);
    fields.push({ name, type, length });
  }
  return fields;
}

function valueOf(type: string, raw: string): string {
  const value = type === "C" ? raw.trimEnd() : raw.trim();
  if (NOTES.has(type)) return value ? "(a long note, kept in another file)" : "";
  if (type === "D") return /^\d{8}$/.test(value) ? value.replace(/(....)(..)(..)/, "$1-$2-$3") : value;
  if (type === "L") return /^[YT]$/i.test(value) ? "yes" : /^[NF]$/i.test(value) ? "no" : "";
  // A spreadsheet runs text that begins like a formula. A phone number such as +91 98 is left alone.
  if (type === "C" && /^\s*([=@]|[+-](?![\d\s.()/-]*$))/.test(value)) return `'${value}`;
  return value;
}

const cell = (value: string) => (/[",\r\n]|^\s|\s$/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

/** An old dBASE table as a spreadsheet can open it. Records that the program had marked as deleted are left out. */
export function dbfToCsv(bytes: Uint8Array): string {
  const refuse = () => new Refused("This file isn't a table that Attic can read. You can still download it as it is.");
  if (bytes.length < 33 || !KINDS.has(bytes[0]!)) throw refuse();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const [count, header, size] = [view.getUint32(4, true), view.getUint16(8, true), view.getUint16(10, true)];
  const fields = fieldsOf(bytes, Math.min(header, bytes.length));
  if (fields.length === 0 || fields.some(({ name }) => !name) || size !== 1 + fields.reduce((sum, { length }) => sum + length, 0)) throw refuse();
  // Numbers, dates and money can also be kept as raw bytes, which would come out as nonsense.
  if (fields.some(({ type }) => !"CNFDLM".includes(type) && !NOTES.has(type))) throw refuse();

  const rows = [fields.map(({ name }) => name)];
  // A program that was switched off early may have promised more records than it wrote.
  for (let i = 0, at = header; i < count && at + size <= bytes.length; i++, at += size) {
    if (bytes[at] === 0x2a) continue;
    let from = at + 1;
    rows.push(fields.map(({ type, length }) => valueOf(type, letters(bytes.subarray(from, (from += length))))));
  }
  // The mark at the start tells Excel which letters these are.
  return `\ufeff${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}
