import type { CSSProperties } from "react";

/** Decoration that moves, hidden from screen readers. How it moves is in motion.css. */

/** Mothilda flies from one side to the other and leaves her thread. `back` is the other way round. */
export const Seam = ({ back = false }: { back?: boolean }) => (
  <div className="seam" data-back={back} aria-hidden="true">
    <div className="seam-thread" />
    <div className="seam-flight"><div className="seam-moth" /></div>
  </div>
);

/** Spread out by a fixed rule, so that every visit looks the same. */
const spread = (at: number, step: number, size: number) => (at * step) % size;

export const Flakes = () => (
  <div className="flakes" aria-hidden="true">
    {Array.from({ length: 16 }, (_, at) => (
      <i key={at} style={{ "--at": `${spread(at, 37, 100)}%`, "--size": `${16 + spread(at, 7, 22)}px`, "--for": `${2.6 + spread(at, 0.7, 1.6)}s`, "--wait": `${spread(at, 0.23, 0.8)}s`, "--drift": `${spread(at, 53, 120) - 60}px` } as CSSProperties} />
    ))}
  </div>
);

/** Hearts, when a word is found again. */
export const Hooray = () => (
  <div className="hooray" aria-hidden="true">
    {Array.from({ length: 14 }, (_, at) => {
      const turn = (at / 14) * 2 * Math.PI;
      return <i key={at} style={{ "--x": `${Math.cos(turn) * (170 + spread(at, 61, 130))}px`, "--y": `${Math.sin(turn) * (120 + spread(at, 47, 90)) - 60}px`, "--turn": `${spread(at, 83, 160) - 80}deg` } as CSSProperties} />;
    })}
  </div>
);
