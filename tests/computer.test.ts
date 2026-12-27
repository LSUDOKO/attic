import { expect, test } from "bun:test";
import { glassWidth } from "../src/web/Computer";

const TEXT = { width: 640, height: 400 };

test("the case fits around the old screen without making it smaller", () => {
  expect(glassWidth(TEXT, 1440, 900, 1)).toBe(1280);
  // With a scrollbar.
  expect(glassWidth(TEXT, 1425, 900, 1)).toBe(1280);
  expect(glassWidth(TEXT, 1280, 720, 1)).toBe(640);
  expect(glassWidth(TEXT, 1440, 900, 2)).toBe(1280);
});

test("the case is left out when the old screen needs its room", () => {
  expect(glassWidth(TEXT, 1280, 800, 1)).toBeNull();
  expect(glassWidth(TEXT, 390, 844, 3)).toBeNull();
  // Two times 720 fills a window of 1440 from side to side.
  expect(glassWidth({ width: 720, height: 400 }, 1440, 900, 1)).toBeNull();
});

test("a smaller picture keeps the glass, and a fraction of a pixel is rounded up", () => {
  expect(glassWidth({ width: 320, height: 200 }, 1440, 900, 1)).toBe(1280);
  expect(glassWidth(TEXT, 1000, 700, 1.1)).toBe(582);
});
