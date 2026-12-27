/** Turns a key on the visitor's keyboard into the number that the emulator uses for it. */

const NAMED: Record<string, number> = {
  Space: 32, Quote: 39, Comma: 44, Minus: 45, Period: 46, Slash: 47, Semicolon: 59, Equal: 61, BracketLeft: 91, Backslash: 92, BracketRight: 93, Backquote: 96,
  Escape: 256, Enter: 257, Tab: 258, Backspace: 259, Insert: 260, Delete: 261, ArrowRight: 262, ArrowLeft: 263, ArrowDown: 264, ArrowUp: 265,
  PageUp: 266, PageDown: 267, Home: 268, End: 269, ShiftLeft: 340, ControlLeft: 341, AltLeft: 342, ShiftRight: 340, ControlRight: 341, AltRight: 342,
  NumpadEnter: 257, NumpadDecimal: 46, NumpadDivide: 47, NumpadSubtract: 45,
};

export function keyNumber(code: string): number | null {
  const letter = code.match(/^Key([A-Z])$/)?.[1] ?? code.match(/^(?:Digit|Numpad)(\d)$/)?.[1];
  if (letter) return letter.charCodeAt(0);
  const f = code.match(/^F(\d{1,2})$/)?.[1];
  if (f && Number(f) <= 10) return 289 + Number(f);
  return NAMED[code] ?? null;
}
