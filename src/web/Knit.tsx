import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Row } from "../../corpus/evaluate";
import type { Verdict } from "../types";
import { BAND, band, blend, type Chart, chartOf, inMotif, knitRows, letterAt, MOTIFS, type Motif, prepare, WOOL, wrap } from "./stitches";

/** The knitted things on the pages. Every one of them is made from real data, or is only decoration and hidden from screen readers. */

const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Calls `frame` with 0 to 1 for a while. Without motion it goes straight to 1. */
function over(ms: number, frame: (part: number) => void): () => void {
  if (ms <= 0 || isCalm()) return frame(1), () => {};
  let asked = 0;
  const began = performance.now();
  const step = (now: number) => {
    const part = Math.min(1, (now - began) / ms);
    frame(part);
    if (part < 1) asked = requestAnimationFrame(step);
  };
  asked = requestAnimationFrame(step);
  return () => cancelAnimationFrame(asked);
}

/** Wool for the style sheet: plain tiles and a Nordic band, made once when the page opens. */
export function spinWool(): void {
  const tile = (name: string, chart: Chart, cell = { w: 6, h: 5 }) => {
    const canvas = document.createElement("canvas");
    knitRows(prepare(canvas, chart, cell), chart, cell);
    const { style } = document.documentElement;
    style.setProperty(`--wool-${name}`, `url(${canvas.toDataURL()})`);
    style.setProperty(`--wool-${name}-size`, `${chart.cols * cell.w}px ${chart.rows * cell.h}px`);
  };
  for (const name of ["berry", "night", "violet", "peri", "snow", "mustard"] as const) tile(name, { cols: 8, rows: 8, at: () => WOOL[name] });
  const nordic = (name: string, motif: Motif, ground: string, lines: string, dots: string) => {
    // As wide as the zigzag and the picture together, so that both go on without a seam.
    tile(name, { cols: 8 * (MOTIFS[motif][0]!.length + 5), rows: BAND, at: (x, y) => band(x, y, motif, ground, lines, dots) });
  };
  nordic("nordic", "flake", WOOL.berry, WOOL.snow, WOOL.mustard);
  nordic("floppies", "floppy", WOOL.indigo, WOOL.peri, WOOL.mustard);
  nordic("moths", "moth", WOOL.violet, WOOL.snow, WOOL.mustard);
}

/** A wall of wool behind a part of the page, with its heading knitted in. The heading stays a real heading. */
export function Wall({ title, children, stops = [WOOL.night, WOOL.indigo, WOOL.violet, WOOL.peri], edge = "flake", className = "" }: {
  title: string;
  children: ReactNode;
  stops?: readonly string[];
  edge?: Motif;
  className?: string;
}) {
  const wall = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [width, setWidth] = useState(0);
  const [lines, setLines] = useState<string[]>([]);
  const knitted = useRef(false);
  const cell = width < 720 ? { w: 4, h: 3.5 } : width < 1500 ? { w: 6, h: 5 } : { w: 7, h: 6 };

  useLayoutEffect(() => {
    const measure = new ResizeObserver(() => {
      setWidth(wall.current!.clientWidth);
    });
    measure.observe(wall.current!);
    return () => measure.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (width) setLines(wrap(title, Math.max(6, Math.floor(heading.current!.clientWidth / (cell.w * 8)))));
  }, [width, title]);
  useLayoutEffect(() => {
    if (!width || lines.length === 0) return;
    const [outer, inner] = [wall.current!.getBoundingClientRect(), heading.current!.getBoundingClientRect()];
    const left = Math.round((inner.left - outer.left) / cell.w);
    const top = Math.round((inner.top - outer.top) / cell.h);
    const cols = Math.ceil(width / cell.w);
    const rows = Math.ceil(outer.height / cell.h);
    const isLetter = (x: number, y: number) => {
      const row = y - top;
      const line = lines[Math.floor(row / 17)];
      return line !== undefined && row >= 0 && x >= left && letterAt(line, x - left, row % 17);
    };
    const chart: Chart = {
      cols, rows,
      at(x, y) {
        if (isLetter(x, y)) return WOOL.snow;
        if (isLetter(x - 1, y - 1)) return WOOL.night;
        if (y >= rows - BAND) return band(x, y - rows + BAND, edge, WOOL.berry, WOOL.snow, WOOL.mustard);
        // Loose snow, one stitch each.
        if (((x * 7919 + y * 104_729 + x * y * 31) >>> 0) % 211 === 0) return WOOL.frost;
        return blend(stops, y / (rows - BAND), x, y);
      },
    };
    const ink = prepare(canvas.current!, chart, cell);
    canvas.current!.style.width = `${cols * cell.w}px`;
    canvas.current!.style.height = `${rows * cell.h}px`;
    let done = 0;
    const again = knitted.current;
    knitted.current = true;
    return over(again ? 0 : 900, (part) => {
      const now = Math.round(rows * part);
      knitRows(ink, chart, cell, done, now);
      done = now;
    });
  }, [width, lines]);

  return (
    <section className={`wall ${className}`} ref={wall}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="wall-inside">
        <h1 className="knitted" ref={heading} style={{ height: lines.length ? lines.length * 17 * cell.h : undefined }}><span className="hidden">{title}</span></h1>
        {children}
      </div>
    </section>
  );
}

const SQUARE = { w: 4, h: 3.5 };
/** How much of the square a program has earned. A hole stays where it fell short. */
export const KNITTED: Record<Verdict, number> = { dead: 0.16, starts: 0.45, responds: 0.72, remembers: 1 };

/** The program's own screen as a knitted square. It grows with every attempt that is kept, and is pulled out again when one is rolled back. */
export function Square({ src, part, word, ms = 700, name }: { src: string | null; part: number; word?: string | null; ms?: number; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [chart, setChart] = useState<Chart | null>(null);
  const now = useRef(0);
  useEffect(() => {
    let current = true;
    if (src) chartOf(src).then((made) => current && setChart(made), () => {});
    return () => void (current = false);
  }, [src]);
  useEffect(() => {
    if (!chart) return;
    const { cols, rows } = chart;
    // The word that proved it is stitched across, in the old computer's own letters.
    const text = word?.slice(0, 10) ?? "";
    // Ten letters only fit when they stand closer together.
    const pitch = text.length > 9 ? 7 : 8;
    const from = Math.floor((cols - text.length * pitch) / 2);
    const isLetter = (x: number, y: number) => x >= 0 && letterAt(text, Math.floor(x / pitch) * 8 + (x % pitch), y);
    const top = rows - 23;
    const whole: Chart = {
      cols, rows,
      at(x, y) {
        if (x < 2 || y < 2 || x >= cols - 2 || y >= rows - 2) return part === 1 && word ? WOOL.mustard : WOOL.peri;
        if (text && y >= top && y < top + 19) return isLetter(x - from, y - top - 2) ? WOOL.snow : WOOL.berry;
        return chart.at(x, y);
      },
    };
    const ink = prepare(canvas.current!, whole, SQUARE);
    const began = now.current;
    return over(ms, (at) => {
      now.current = began + (part - began) * at;
      const first = Math.round(rows * (1 - now.current));
      ink.clearRect(0, 0, cols * SQUARE.w, rows * SQUARE.h);
      knitRows(ink, whole, SQUARE, first);
      if (first <= 0) return;
      needle(ink, cols * SQUARE.w, first * SQUARE.h);
      if (part < began && at < 1) loose(ink, cols * SQUARE.w, first * SQUARE.h, at);
    });
  }, [chart, part, word]);
  return (
    <div className="square">
      <canvas ref={canvas} role="img" aria-label={name} style={{ aspectRatio: `${80 * SQUARE.w} / ${50 * SQUARE.h}` }} />
    </div>
  );
}

function needle(ink: CanvasRenderingContext2D, width: number, y: number) {
  const wood = ink.createLinearGradient(0, y - 7, 0, y + 1);
  wood.addColorStop(0, "#ffe3a8");
  wood.addColorStop(1, "#c98a2b");
  ink.fillStyle = wood;
  ink.beginPath();
  ink.roundRect(-10, y - 6, width - 2, 6, 3);
  ink.fill();
}

/** The wool that comes off while rows are pulled out. */
function loose(ink: CanvasRenderingContext2D, width: number, y: number, at: number) {
  ink.strokeStyle = WOOL.berry;
  ink.lineWidth = 3;
  ink.beginPath();
  for (let x = 0; x <= width; x += 4) ink.lineTo(width - x, y - 14 - x * 0.12 + Math.sin(x / 9 + at * 18) * 6);
  ink.stroke();
}

type Mode = "defaults" | "fixes" | "agent";
const PATCH = 22;
const SWEATER: [number, number][] = [
  ...[0, 1, 2, 3].flatMap((y) => [0, 1, 2, 3, 4].map((x): [number, number] => [x + 2, y])),
  [1, 0], [1, 1], [0, 1], [0, 2], [0, 3], [7, 0], [7, 1], [8, 1], [8, 2], [8, 3],
];
/** Ribs of the collar, and of the cuffs and the hem. */
const NECK = 8;
const HEM = 7;
const COLOURS = [
  [WOOL.berry, WOOL.snow], [WOOL.violet, WOOL.mustard], [WOOL.peri, WOOL.indigo], [WOOL.mustard, WOOL.berry], [WOOL.snow, WOOL.berry], [WOOL.indigo, WOOL.peri], [WOOL.pine, WOOL.snow],
] as const;
const SAID: Record<Verdict, string> = { dead: "didn't start", starts: "only started", responds: "answers the keyboard", remembers: "remembers" };

/** One patch of the sweater: its own pattern, and a hole as big as what is missing. */
function patch(at: number, verdict: Verdict, x: number, y: number): string | null {
  const [main, other] = COLOURS[(at * 5 + (at >> 2)) % COLOURS.length]!;
  const edge = x === 0 || y === 0 || x === PATCH - 1 || y === PATCH - 1;
  if (edge) return WOOL.night;
  const ragged = Math.hypot(x - 10.5, (y - 10.5) * 1.05) + Math.sin(x * 1.7 + at) * 0.9 + Math.cos(y * 2.1 + at) * 0.9;
  if (verdict === "dead" && ragged < 7.5) return ragged > 6 && (x + y * 3 + at) % 4 === 0 ? main : null;
  if (verdict === "starts" && ragged < 3.6) return null;
  if (verdict === "remembers") {
    const heart = inMotif("heart", x - 8, y - 8);
    if (heart) return main === WOOL.berry || main === WOOL.snow ? WOOL.mustard : WOOL.berry;
    if (x > 5 && x < 16 && y > 5 && y < 16) return main === WOOL.snow ? WOOL.night : WOOL.snow;
  }
  const isOther = [y % 6 < 2, (x + y) % 6 < 2, (x >> 2) % 2 === (y >> 2) % 2, Math.abs((x % 8) - 4) === y % 5, x % 5 === 2 && y % 5 === 2, x % 6 < 2][at % 6];
  return isOther ? other : main;
}

/** Every measured program as one patch. The same thirty, with ordinary settings, with known fixes, and with a model. */
export function Sweater({ rows }: { rows: Row[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wool = useRef<HTMLDivElement>(null);
  const modes: [Mode, string][] = [["defaults", "Ordinary settings"], ["fixes", "Known fixes"], ...(rows.every(({ agent }) => agent) ? [["agent", "With an AI model"] as [Mode, string]] : [])];
  const [mode, setMode] = useState<Mode>(modes.at(-1)![0]);
  const touched = useRef(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const [narrow, setNarrow] = useState(() => innerWidth < 720);
  useEffect(() => {
    const resized = () => setNarrow(innerWidth < 720);
    addEventListener("resize", resized);
    return () => removeEventListener("resize", resized);
  }, []);
  const places = rows.map((_, at): [number, number] => (narrow || rows.length !== SWEATER.length ? [at % 5, Math.floor(at / 5)] : SWEATER[at]!));
  const [wide, high] = [Math.max(...places.map(([x]) => x)) + 1, Math.max(...places.map(([, y]) => y)) + 1];
  const tall = high * PATCH + NECK + HEM;
  const result = (row: Row, of = mode) => row[of]?.verdict ?? row.fixes.verdict;
  useEffect(() => {
    const at = new Map(places.map(([x, y], i) => [`${x} ${y}`, i]));
    const chart: Chart = {
      cols: wide * PATCH, rows: high * PATCH + NECK + HEM,
      at(x, line) {
        const y = line - NECK;
        const [column, rib] = [Math.floor(x / PATCH), x % 4 < 2 ? WOOL.berry : WOOL.wine];
        if (y < 0) return !narrow && column > 2 && column < 6 ? rib : null;
        if (y >= high * PATCH) return at.has(`${column} ${high - 1}`) ? (x % 4 < 2 ? WOOL.snow : WOOL.frost) : null;
        const i = at.get(`${Math.floor(x / PATCH)} ${Math.floor(y / PATCH)}`);
        return i === undefined ? null : patch(i, result(rows[i]!), x % PATCH, y % PATCH);
      },
    };
    const cell = { w: 5, h: 4.5 };
    const ink = prepare(canvas.current!, chart, cell);
    knitRows(ink, chart, cell);
  }, [mode, narrow, rows]);
  // It mends itself once, when a visitor gets to it. A press on a button ends that.
  useEffect(() => {
    if (isCalm()) return;
    setMode("defaults");
    let timer: ReturnType<typeof setTimeout> | undefined;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry!.isIntersecting) return;
      seen.disconnect();
      const next = (at: number) => {
        timer = setTimeout(() => {
          if (touched.current || at >= modes.length) return;
          setMode(modes[at]![0]);
          next(at + 1);
        }, 1_800);
      };
      next(1);
    }, { threshold: 0.6 });
    seen.observe(wool.current!);
    return () => (seen.disconnect(), clearTimeout(timer));
  }, []);
  const reached = rows.filter((row) => result(row) === row.goal).length;
  const shown = chosen === null ? null : rows[chosen]!;
  return (
    <div className="sweater stack">
      <div className="row" role="group" aria-label="How the programs were run">
        {modes.map(([name, words]) => <button key={name} type="button" className="tab" aria-pressed={mode === name} onClick={() => ((touched.current = true), setMode(name))}>{words}</button>)}
      </div>
      <div className="sweater-wool" ref={wool}>
        <canvas ref={canvas} aria-hidden="true" />
        {rows.map((row, i) => (
          <button
            key={row.id} type="button" className="patch" style={{ left: `${(places[i]![0] / wide) * 100}%`, top: `${((places[i]![1] * PATCH + NECK) / tall) * 100}%`, width: `${100 / wide}%`, height: `${(PATCH / tall) * 100}%` }}
            aria-label={`${row.title}: ${SAID[result(row)]}`} aria-pressed={chosen === i} onClick={() => setChosen(i)} onPointerEnter={() => setChosen(i)} onFocus={() => setChosen(i)}
          />
        ))}
      </div>
      <p className="sweater-says" role="status"><strong>{reached} of {rows.length}</strong> got as far as they could. {shown ? <>{shown.title}: {SAID[result(shown)]}.</> : "Point at a patch to see which program it is."}</p>
    </div>
  );
}
