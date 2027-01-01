import { expect, test } from "bun:test";
import { TONES, WOOL } from "../src/web/stitches";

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
    ["ink", "snow"], ["ink", "cream"], ["ink", "blush"], ["ink", "mustard"], ["link", "snow"], ["link", "cream"], ["link", "blush"], ["quiet", "snow"], ["quiet", "cream"],
    ["white", "berry"], ["white", "wine"], ["white", "pine"], ["white", "ink"], ["snow", "night"], ["snow", "plum"], ["mustard", "night"], ["mustard", "plum"],
  ] as const) {
    expect(contrast(words, ground), `${words} on ${ground}`).toBeGreaterThanOrEqual(4.5);
  }
});

test("there is no blue, in the pages or in the wool, and old screens keep their contrast", () => {
  const isBlue = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
    return b > r && b >= g;
  };
  const used = [...css.matchAll(/#[0-9a-fA-F]{6}\b/g)].map(([hex]) => hex);
  expect([...used, ...Object.values(WOOL)].filter(isBlue)).toEqual([]);
  expect(TONES.filter(([r, , b]) => b >= r)).toEqual([]);
  // White words on the blue of an old program, in the warm colours that stand in for both.
  const shade = (tone: readonly number[]) => 0.2126 * tone[0]! ** 2.2 + 0.7152 * tone[1]! ** 2.2 + 0.0722 * tone[2]! ** 2.2;
  expect((shade(TONES.at(-1)!) + 0.05) / (shade(TONES[1]) + 0.05)).toBeGreaterThan(7);
});
