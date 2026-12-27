import type { CSSProperties, ReactNode } from "react";
import { Img, staticFile } from "remotion";

/** The 16 VGA colours have two greys. The dark one is only for the sides that face away from the light. */
export const C = { blue: "#0000aa", white: "#ffffff", yellow: "#ffff55", grey: "#aaaaaa", dark: "#555555", black: "#000000", green: "#55ff55" };
export const VGA = '"Attic VGA", monospace';

const face: CSSProperties = { position: "absolute", left: "50%", top: "50%", backfaceVisibility: "hidden" };
/** A block with six sides, its middle at the middle of its parent. */
export function Block({ w, h, d, at = "", front, colour = C.grey, side = C.dark }: { w: number; h: number; d: number; at?: string; front?: ReactNode; colour?: string; side?: string }) {
  const sheet = (width: number, height: number, turn: string, out: number, background: string, inside?: ReactNode) => (
    <div style={{ ...face, width, height, margin: `${-height / 2}px 0 0 ${-width / 2}px`, background, transform: `${turn} translateZ(${out}px)` }}>{inside}</div>
  );
  return (
    <div style={{ position: "absolute", left: "50%", top: "50%", transformStyle: "preserve-3d", transform: at }}>
      {sheet(w, h, "", d / 2, colour, front)}
      {sheet(w, h, "rotateY(180deg)", d / 2, side)}
      {sheet(d, h, "rotateY(90deg)", w / 2, side)}
      {sheet(d, h, "rotateY(-90deg)", w / 2, side)}
      {sheet(w, d, "rotateX(90deg)", h / 2, C.white)}
      {sheet(w, d, "rotateX(-90deg)", h / 2, C.black)}
    </div>
  );
}

/** An old monitor on its case, with the first 12 lines of a recorded screen in it, twice as large. */
export function Computer({ screen, turn, tilt = -8 }: { screen: string; turn: number; tilt?: number }) {
  return (
    <div style={{ position: "absolute", left: 1290, top: 480, transformStyle: "preserve-3d", transform: `rotateX(${tilt}deg) rotateY(${turn}deg)` }}>
      <Block w={800} h={600} d={90} at="translateY(-90px) translateZ(150px)" front={
        <div style={{ position: "absolute", left: 48, top: 48, width: 704, height: 464, background: C.black, border: `16px solid ${C.dark}`, boxSizing: "border-box" }}>
          <div style={{ position: "absolute", left: 16, top: 16, width: 640, height: 384, overflow: "hidden" }}>
            <Img src={staticFile(screen)} style={{ width: 1280, height: 800, imageRendering: "pixelated" }} />
          </div>
        </div>
      } />
      <Block w={620} h={470} d={300} at="translateY(-90px) translateZ(-44px)" />
      <Block w={300} h={48} d={240} at="translateY(232px) translateZ(20px)" side={C.dark} />
      <Block w={880} h={130} d={560} at="translateY(324px) translateZ(20px)" front={
        <>
          <div style={{ position: "absolute", right: 48, top: 40, width: 260, height: 16, background: C.black }} />
          <div style={{ position: "absolute", left: 48, top: 44, width: 32, height: 32, background: C.green }} />
        </>
      } />
    </div>
  );
}

export function Stage({ children }: { children: ReactNode }) {
  return <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: C.blue, perspective: 2000, perspectiveOrigin: "50% 42%" }}>{children}</div>;
}
