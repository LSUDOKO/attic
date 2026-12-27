import { expect, test } from "bun:test";

const css = await Bun.file(new URL("../src/web/styles.css", import.meta.url)).text();
const colour = (name: string) => css.match(new RegExp(`--${name}: *(#[0-9a-fA-F]{6})`))![1]!;

function brightness(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255).map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(one: string, other: string): number {
  const [light, dark] = [brightness(colour(one)), brightness(colour(other))].toSorted((a, b) => b - a);
  return (light! + 0.05) / (dark! + 0.05);
}

test("every pair of colours that carries words can be read", () => {
  for (const [words, ground] of [
    ["white", "blue"], ["yellow", "blue"], ["black", "grey"], ["blue", "grey"], ["black", "yellow"], ["white", "black"], ["green", "black"], ["yellow", "black"], ["red", "black"],
  ] as const) {
    expect(contrast(words, ground), `${words} on ${ground}`).toBeGreaterThanOrEqual(4.5);
  }
});

test("red is never put on blue, where it can't be read", () => {
  expect(contrast("red", "blue")).toBeLessThan(4.5);
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/(?:^|[^-])color: *var\(--red\)/.test(body!)) expect(body, selector!.trim()).toContain("background: var(--black)");
  }
});
