import type { KEY_NAMES, KeyStep } from "../types";

/** The key numbers `emulators` expects. One stroke is every key held at the same moment. */
export type Stroke = number[];

const NAMED: Record<(typeof KEY_NAMES)[number], number> = {
  escape: 256, enter: 257, tab: 258, backspace: 259, insert: 260, delete: 261, right: 262, left: 263, down: 264, up: 265,
  pageup: 266, pagedown: 267, home: 268, end: 269, space: 32,
  f1: 290, f2: 291, f3: 292, f4: 293, f5: 294, f6: 295, f7: 296, f8: 297, f9: 298, f10: 299,
};
const HELD: Record<string, number> = { shift: 340, ctrl: 341, alt: 342 };

const PLAIN = " ',-./0123456789;=[\\]`";
const SHIFTED: Record<string, string> = {
  "!": "1", "@": "2", "#": "3", $: "4", "%": "5", "^": "6", "&": "7", "*": "8", "(": "9", ")": "0",
  _: "-", "+": "=", "{": "[", "}": "]", "|": "\\", ":": ";", '"': "'", "<": ",", ">": ".", "?": "/", "~": "`",
};

export function strokesFor(step: Exclude<KeyStep, { type: "waitFor" }>): Stroke[] {
  if (step.type === "text") return [...step.text].map(charStroke);
  const parts = step.key.split("+");
  const name = parts.pop()!;
  const code = name in NAMED ? NAMED[name as keyof typeof NAMED] : charStroke(name)[0]!;
  return [[...parts.map((held) => HELD[held]!), code]];
}

function charStroke(char: string): Stroke {
  if (/^[a-z]$/.test(char)) return [char.toUpperCase().charCodeAt(0)];
  if (/^[A-Z]$/.test(char)) return [HELD.shift!, char.charCodeAt(0)];
  if (PLAIN.includes(char)) return [char.charCodeAt(0)];
  const base = SHIFTED[char];
  if (base) return [HELD.shift!, base.charCodeAt(0)];
  throw new Error(`No DOS key for ${JSON.stringify(char)}`);
}
