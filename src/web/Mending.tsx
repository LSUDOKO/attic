import { useEffect, useRef, useState } from "react";
import type { Attempt } from "../repair/loop";
import type { RepairRow } from "../repair/store";
import { asPicture, DECIDED, lastScreen, whatHappened, whatWasTried } from "./attempts";
import { KNITTED, Square } from "./Knit";
import { Problem, Result, useLoaded, Waiting } from "./parts";

const READ_MS = 2_600;
const TRY_MS = 900;

/** How much is knitted before each attempt and after it. An attempt that gets no further adds nothing. */
export function growth(attempts: Attempt[]): { before: number; after: number }[] {
  let reached = 0;
  return attempts.map(({ verdict, kept }) => {
    const before = reached;
    if (kept) reached = Math.max(reached, KNITTED[verdict]);
    return { before, after: reached };
  });
}

/** One real repair, attempt by attempt, as a square that grows and is pulled out again. */
export function Mending({ id }: { id: string }) {
  const { data, problem } = useLoaded<{ repair: RepairRow; attempts: Attempt[] }>(`/api/repairs/${id}`);
  if (problem) return <Problem>{problem}</Problem>;
  if (!data) return <Waiting>Finding the knitting...</Waiting>;
  return <Steps {...data} />;
}

function Steps({ repair, attempts }: { repair: RepairRow; attempts: Attempt[] }) {
  const [at, setAt] = useState(attempts.length - 1);
  const [playing, setPlaying] = useState(false);
  const [trying, setTrying] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const grown = growth(attempts);
  const attempt = attempts[at]!;
  const { before, after } = grown[at]!;
  const round = attempt.verdict === "remembers" ? attempt.proof?.rounds[0] : undefined;
  const best = attempts.findLast((each) => each.verdict === "remembers") ?? attempts.at(-1)!;

  const go = (to: number) => {
    setAt(to);
    setTrying(true);
  };
  useEffect(() => {
    if (!trying) return;
    const timer = setTimeout(() => setTrying(false), TRY_MS);
    return () => clearTimeout(timer);
  }, [trying, at]);
  useEffect(() => {
    if (!playing || trying) return;
    if (at === attempts.length - 1) return setPlaying(false);
    const timer = setTimeout(() => go(at + 1), READ_MS);
    return () => clearTimeout(timer);
  }, [playing, trying, at]);

  const part = trying ? Math.max(after, Math.min(0.96, before + 0.14)) : after;
  return (
    <div className="mending">
      <div className="stack">
        <Square src={asPicture(lastScreen(best))?.src ?? null} part={part} word={round?.token} ms={trying ? 700 : 500} name={`${repair.title} as a knitted square, ${Math.round(after * 100)} of 100 rows done`} />
        <p className="row">
          <button type="button" onClick={() => (playing ? setPlaying(false) : (go(0), setPlaying(true)))}>{playing ? "Stop" : "Mend it again"}</button>
          <a className="button quiet" href={`/repair/${repair.id}`}>See the real screens</a>
        </p>
      </div>
      <div className="stack">
        <ol className="plain tries" ref={list} aria-label="Attempts">
          {attempts.map((each, i) => (
            <li key={each.number}>
              <button type="button" className="try" data-kept={grown[i]!.after > grown[i]!.before} aria-pressed={i === at} aria-label={`Attempt ${each.number}`} onClick={() => (setPlaying(false), go(i))}>{each.number}</button>
            </li>
          ))}
        </ol>
        <div className="try-card" aria-live={playing ? "off" : "polite"}>
          <Result verdict={attempt.verdict} />
          <h3>{whatWasTried(attempt)}</h3>
          {attempt.decidedBy !== "start" && <p><strong>{DECIDED[attempt.decidedBy]}.</strong> {attempt.reason}</p>}
          <p>{whatHappened(attempt)}</p>
          <p className="try-end">{!attempt.kept ? "Rolled back. The disk is as it was before this attempt." : after > before ? "Kept, because it got further." : "It got no further, so the square doesn't grow."}</p>
        </div>
      </div>
    </div>
  );
}
