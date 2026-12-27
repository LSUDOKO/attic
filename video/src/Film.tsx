import { type ReactNode } from "react";
import { Easing, Img, interpolate, Series, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { Box, Manifest, Reel } from "./manifest";
import { C, Computer, Stage, VGA } from "./solid";
import { text } from "./text";

export const FPS = 30;
const s = (seconds: number) => Math.round(seconds * FPS);
const W = 1632, H = 832;

const TITLE = s(5), HOME = s(6), PROOF = s(14), RESULTS = s(13), END = s(6);
/** The page's own replay is made for someone who can scroll back. This gives everyone time to read. */
const REPAIR_SPEED = 0.5;
const repairLength = ({ repair }: Manifest) => s((repair.ms - repair.marks.play) / 1000 / REPAIR_SPEED);
const playLength = ({ play }: Manifest) => s(play.ms / 1000);
export const lengthOf = (manifest: Manifest) => TITLE + HOME + repairLength(manifest) + PROOF + playLength(manifest) + RESULTS + END;

const smooth = { easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** What to look at: from this frame on, this place and this width of the page. */
type Look = { from: number; x: number; y: number; width: number };
function useCamera(looks: Look[]): { x: number; y: number; scale: number } {
  const frame = useCurrentFrame();
  let { x, y, width } = looks[0]!;
  for (const next of looks.slice(1)) {
    const part = interpolate(frame, [next.from, next.from + 26], [0, 1], smooth);
    x += (next.x - x) * part;
    y += (next.y - y) * part;
    width += (next.width - width) * part;
  }
  return { x, y, scale: W / width };
}
const lookAt = (from: number, box: Box, width: number, up = 24): Look => ({ from, width, x: Math.max(0, box.x + box.width / 2 - width / 2), y: Math.max(0, box.y - up) });

/** A page in a window that swings in like a door. */
function Window({ children }: { children: ReactNode }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const turn = interpolate(frame, [0, 24], [-82, 0], { easing: Easing.out(Easing.cubic), extrapolateRight: "clamp" }) + interpolate(frame, [durationInFrames - 12, durationInFrames], [0, 82], { easing: Easing.in(Easing.cubic), extrapolateLeft: "clamp" });
  const settled = turn === 0;
  return (
    <div style={{ position: "absolute", left: (1920 - W) / 2, top: 40, width: W, height: H, transformStyle: "preserve-3d", transform: settled ? undefined : `rotateY(${turn}deg)` }}>
      <div style={{ position: "absolute", left: 16, top: 16, width: W + 16, height: H + 16, background: C.black, transform: settled ? undefined : "translateZ(-60px)" }} />
      <div style={{ position: "absolute", inset: -8, background: C.white }} />
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: C.blue }}>{children}</div>
    </div>
  );
}

function Page({ file, width, looks }: { file: string; width: number; looks: Look[] }) {
  const { x, y, scale } = useCamera(looks);
  return <Img src={staticFile(file)} style={{ position: "absolute", left: 0, top: 0, width, transformOrigin: "0 0", transform: `scale(${scale}) translate(${-x}px, ${-y}px)` }} />;
}

/** The newest picture that had been taken by then. */
const shotAt = (reel: Reel<string>, ms: number) => (reel.shots.findLast(({ at }) => at <= ms) ?? reel.shots[0]!).file;

type Line = { from: number; words: string };
function Caption({ lines, note }: { lines: Line[]; note: string }) {
  const frame = useCurrentFrame();
  const line = lines.findLast(({ from }) => frame >= from) ?? lines[0]!;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 160, background: C.black, fontFamily: VGA, whiteSpace: "pre", padding: "24px 56px" }}>
      <div style={{ fontSize: 48, lineHeight: "56px", color: C.white }}>{line.words.slice(0, Math.max(0, (frame - line.from) * 3))}</div>
      <div style={{ fontSize: 32, lineHeight: "40px", marginTop: 12, color: C.grey }}>{note}</div>
    </div>
  );
}

function Big({ name, line, note, screen }: { name: string; line: string[]; note: ReactNode; screen: string }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const turn = interpolate(frame, [0, 40, durationInFrames], [-75, -30, -18], { easing: Easing.out(Easing.quad), extrapolateRight: "clamp" });
  const typed = (words: string, from: number) => words.slice(0, Math.max(0, Math.floor((frame - from) * 1.5)));
  return (
    <Stage>
      <Computer screen={screen} turn={turn} />
      <div style={{ position: "absolute", left: 112, top: 216, fontFamily: VGA, color: C.white, whiteSpace: "pre" }}>
        <div style={{ fontSize: 160, lineHeight: "160px", color: C.yellow }}>{name}</div>
        {line.map((words, i) => <div key={words} style={{ fontSize: 64, lineHeight: "80px", height: 80, marginTop: i === 0 ? 48 : 0 }}>{typed(words, 12 + i * 13)}</div>)}
      </div>
      <div style={{ position: "absolute", left: 112, bottom: 80, fontFamily: VGA, fontSize: 32, lineHeight: "48px", color: C.white }}>{note}</div>
    </Stage>
  );
}

function Repair({ manifest }: { manifest: Manifest }) {
  const { repair, facts } = manifest;
  const words = text(facts).repair;
  const frame = useCurrentFrame();
  const { marks } = repair;
  const when = (ms: number) => Math.round(((ms - marks.play) / 1000 / REPAIR_SPEED) * FPS);
  const wide = { x: -32, y: -24, width: 1312 }, close = { x: -24, y: -24, width: 708 };
  return (
    <Stage>
      <Window>
        <Page file={shotAt(repair, marks.play + (frame / FPS) * 1000 * REPAIR_SPEED)} width={1248} looks={[{ ...close, from: 0 }, { ...wide, from: s(2) }, { ...close, from: when(marks.rollback) - 20 }, { ...wide, from: when(marks.done) - 12 }]} />
      </Window>
      <Caption note={words.note} lines={[
        { from: 12, words: words.first }, { from: when(marks.second), words: words.second }, { from: when(marks.rollback), words: words.rollback },
        { from: when(marks.firstScreen), words: words.firstScreen }, { from: when(marks.done), words: words.done },
      ]} />
    </Stage>
  );
}

function Proof({ manifest }: { manifest: Manifest }) {
  const { proof, facts } = manifest;
  const words = text(facts).proof;
  const { first, second } = proof.boxes;
  const half = (from: number, right: boolean): Look => ({ from, x: first.x + (right ? first.width / 2 - 8 : -16), y: first.y - 16, width: 680 });
  return (
    <Stage>
      <Window><Page file={proof.file} width={proof.width} looks={[half(0, false), half(s(4.5), true), lookAt(s(9), second, proof.width, 124)]} /></Window>
      <Caption note={words.note} lines={[{ from: 12, words: words.save }, { from: s(4.5), words: words.open }, { from: s(9), words: words.twice }]} />
    </Stage>
  );
}

function Play({ manifest }: { manifest: Manifest }) {
  const { play, facts } = manifest;
  const words = text(facts).play;
  const frame = useCurrentFrame();
  const { marks, screen } = play;
  const when = (ms: number) => s(ms / 1000);
  return (
    <Stage>
      <Window><Page file={shotAt(play, (frame / FPS) * 1000)} width={1600} looks={[{ from: 0, x: 0, y: screen.y - 60, width: 1600 }]} /></Window>
      <Caption note={words.note} lines={[
        { from: 0, words: words.ready }, { from: when(marks.typing), words: words.typing }, { from: when(marks.saved), words: words.saved },
        { from: when(marks.reload), words: words.reload }, { from: when(marks.back) + 30, words: words.back }, { from: when(marks.found), words: words.found },
      ]} />
    </Stage>
  );
}

function Results({ manifest }: { manifest: Manifest }) {
  const { results, facts } = manifest;
  const words = text(facts).results;
  const frame = useCurrentFrame();
  const { counts, short } = results.boxes;
  const second = s(6.5);
  return (
    <Stage>
      <Window><Page file={results.file} width={results.width} looks={[lookAt(0, counts, 1168, 80), lookAt(second, short, 1168, 40), lookAt(second + s(3), { ...short, y: short.y + short.height - 520 }, 1168, 40)]} /></Window>
      <Caption note={frame < second ? words.countsNote : words.shortNote} lines={[{ from: 12, words: words.counts }, { from: second, words: words.short }]} />
    </Stage>
  );
}

function Home({ manifest }: { manifest: Manifest }) {
  const { home, facts } = manifest;
  const words = text(facts).home;
  return (
    <Stage>
      <Window><Page file={home.file} width={home.width} looks={[{ from: 0, x: 0, y: 40, width: home.width }]} /></Window>
      <Caption note={words.note} lines={[{ from: 12, words: words.caption }]} />
    </Stage>
  );
}

export function Film({ manifest }: { manifest: Manifest | null }) {
  if (!manifest) return null;
  const { title, end } = text(manifest.facts);
  return (
    <Series>
      <Series.Sequence durationInFrames={TITLE}><Big {...title} screen="capture/crash.png" /></Series.Sequence>
      <Series.Sequence durationInFrames={HOME}><Home manifest={manifest} /></Series.Sequence>
      <Series.Sequence durationInFrames={repairLength(manifest)}><Repair manifest={manifest} /></Series.Sequence>
      <Series.Sequence durationInFrames={PROOF}><Proof manifest={manifest} /></Series.Sequence>
      <Series.Sequence durationInFrames={playLength(manifest)}><Play manifest={manifest} /></Series.Sequence>
      <Series.Sequence durationInFrames={RESULTS}><Results manifest={manifest} /></Series.Sequence>
      <Series.Sequence durationInFrames={END}>
        <Big {...end} screen="capture/works.png" note={<><div>{end.status}</div><div style={{ color: C.yellow }}>{end.address}</div></>} />
      </Series.Sequence>
    </Series>
  );
}
