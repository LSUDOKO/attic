import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { blink, leanToPointer, warmUp } from "./motion";
import { fit } from "./Screen";

export type Power = "off" | "starting" | "on" | "lost";
type Size = { width: number; height: number };

/** What the case needs beside the picture, on both sides together. */
const SIDES = 64;
const NARROWEST = 700;
const USUAL = { width: 640, height: 400 };

/** How wide the glass is, or null when the case would make the old screen smaller than it is without one. */
export function glassWidth(size: Size, room: number, tallest: number, density?: number): number | null {
  if (room < NARROWEST) return null;
  const widths = [size, USUAL].map((each) => [fit(each, room - SIDES, tallest, density), fit(each, room, tallest, density)] as const);
  // Rounded up, because the browser cuts fractions of a pixel off and the picture would then drop a whole step.
  return widths.every(([inside, bare]) => inside === bare) ? Math.ceil(Math.max(...widths.map(([inside]) => inside))) : null;
}

/** The same for the window as it is now, with some of its height kept for other things. */
export function useGlassWidth(size: Size | null, spare: number): number | null {
  const read = () => [document.documentElement.clientWidth, window.innerHeight] as const;
  const [[room, tallest], setWindow] = useState(read);
  useEffect(() => {
    const resized = () => setWindow(read());
    resized();
    window.addEventListener("resize", resized);
    return () => window.removeEventListener("resize", resized);
  }, []);
  return glassWidth(size ?? USUAL, room, tallest - spare);
}

/** A box with depth. Its front is flat on the page, so whatever is on it stays sharp, and the rest goes back from there. */
function Box({ name, children }: { name: string; children?: ReactNode }) {
  return (
    <div className={`box ${name}`}>
      {["top", "left", "right"].map((side) => <i key={side} className={`side ${side}`} aria-hidden="true" />)}
      {children}
    </div>
  );
}

/**
 * An old desktop computer around a screen. The elements are the same with and without the case,
 * because a screen that is put somewhere else on the page loses the keyboard.
 */
export function Computer({ children, bare = false, glass, power, savedAt, warm, faces }: {
  children: ReactNode;
  bare?: boolean;
  /** The width of the glass. Without it, the computer is as wide as its place on the page. */
  glass?: number;
  power: Power;
  /** The drive's light blinks when this changes. */
  savedAt?: Date | null;
  /** Switches on with a cold screen, once, when this becomes true. */
  warm?: boolean;
  /** True when somebody works on this screen, so that it turns straight to a pointer that is on it. */
  faces?: boolean;
}) {
  const desk = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLElement>(null);
  const drive = useRef<HTMLElement>(null);
  const dark = useRef<HTMLElement>(null);
  const beam = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (warm) return warmUp({ light: light.current!, dark: dark.current!, beam: beam.current! });
  }, [warm]);
  useEffect(() => {
    if (!bare) return leanToPointer(desk.current!, body.current!, (over) => Boolean(faces && over.closest(".glass")));
  }, [bare, faces]);
  useEffect(() => {
    if (savedAt) return blink(drive.current!);
  }, [savedAt]);
  return (
    <div className="computer" ref={desk} data-case={bare ? undefined : ""} data-power={power}>
      <div className="body" ref={body}>
        <i className="floor" aria-hidden="true" />
        <Box name="monitor">
          <div className="bezel">
            <div className="glass" style={{ width: bare ? undefined : glass }}>
              {children}
              <i className="dark" ref={dark} aria-hidden="true" />
              <i className="beam" ref={beam} aria-hidden="true" />
              <i className="shine" aria-hidden="true" />
            </div>
            <div className="chin" aria-hidden="true"><i className="badge" /><i className="knob" /><i className="knob" /></div>
          </div>
        </Box>
        <Box name="neck" />
        <Box name="base">
          <div className="front" aria-hidden="true">
            <i className="vents" />
            <span className="switches"><i className="power" ref={light} /><i className="button" /></span>
            <span className="floppy"><i className="slot" /><i className="busy" ref={drive} /><i className="eject" /></span>
          </div>
        </Box>
      </div>
    </div>
  );
}
