import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from "react";

type Size = { width: number; height: number };

/**
 * An old computer's picture, enlarged by whole steps so that every pixel stays square and sharp.
 * The exact text of the screen is there for screen readers.
 */
export function Screen({ picture, wait, shape = { width: 640, height: 400 }, mark, full, children, name, quiet }: {
  picture: (Size & { src: string; text: string | null }) | null;
  wait?: ReactNode;
  shape?: Size;
  /** A word to point at, when it is on the screen. */
  mark?: string;
  /** Alone on the page, so it may be as big as the window. */
  full?: boolean;
  children?: ReactNode;
  name: string;
  /** True when the text changes all the time and should be read on request only. */
  quiet?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const measure = new ResizeObserver(([entry]) => setRoom(entry!.contentRect.width));
    measure.observe(box.current!);
    return () => measure.disconnect();
  }, []);
  const size = picture ?? shape;
  const width = fit(size, room, full ? window.innerHeight : undefined);
  const height = (width / size.width) * size.height;
  return (
    <div className="screen" ref={box} style={{ minHeight: height || undefined }}>
      {picture && room > 0 && (
        <div style={{ position: "relative", width, height }}>
          <img src={picture.src} width={width} height={height} style={{ width, height }} alt={picture.text ? "" : `${name}. The program is showing a picture, not text.`} draggable={false} />
          {mark && picture.text && <Mark word={mark} text={picture.text} columns={picture.width >= 640 ? 80 : 40} />}
        </div>
      )}
      {!picture && <div className="wait">{wait}</div>}
      {picture?.text && <pre className="hidden" aria-label={name} tabIndex={quiet ? undefined : -1}>{readable(picture.text) || "The screen is empty."}</pre>}
      {children}
    </div>
  );
}

/** The largest whole enlargement that fits, in width and in height. A phone is too small for that, so there it fills the room. */
export function fit({ width, height }: Size, room: number, tallest = Infinity, density = globalThis.devicePixelRatio || 1): number {
  if (room < width) return room;
  const steps = Math.floor(Math.min((room * density) / width, Math.max((tallest * density) / height, density)));
  return (width * steps) / density;
}

function Mark({ word, text, columns }: { word: string; text: string; columns: number }) {
  const lines = text.split("\n");
  const row = lines.findIndex((line) => line.toUpperCase().includes(word.toUpperCase()));
  if (row < 0) return null;
  const column = lines[row]!.toUpperCase().indexOf(word.toUpperCase());
  const percent = (value: number, of: number) => `${(value / of) * 100}%`;
  const style: CSSProperties = {
    position: "absolute", left: percent(column, columns), width: percent(word.length, columns), top: percent(row, lines.length), height: percent(1, lines.length),
    outline: "2px solid var(--green)", outlineOffset: 1,
  };
  return <span style={style} aria-hidden="true" />;
}

const readable = (text: string) => text.replaceAll("\ufffd", " ").replace(/[─-╿░▒▓█▄▌▐▀]/g, " ").replace(/[^\S\n]+$/gm, "").replace(/\n{2,}/g, "\n").trim();
