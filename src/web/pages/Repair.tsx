import { useEffect, useReducer, useRef, useState } from "react";
import type { Attempt } from "../../repair/loop";
import type { RepairRow, RepairSummary } from "../../repair/store";
import type { ShelfItem } from "../../server/shelf";
import { changeInWords, restingScreen, STOPPED } from "../../repair/words";
import { asPicture, DECIDED, firstScreen, lastScreen, type Moment, momentsFor, NOTHING_YET, type RepairEvent, type Trying, whatHappened, withEvent } from "../attempts";
import { Hear } from "../Say";
import { call, Page, Problem, Result, useLoaded, Waiting } from "../parts";
import { Screen } from "../Screen";
import { useSettings } from "../settings";

type Told = { repair: RepairRow; attempts: Attempt[] };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function RepairPage({ id }: { id: string }) {
  const { data, problem } = useLoaded<Told>(`/api/repairs/${id}`);
  return (
    <Page title={data?.repair.title ?? "Repair"}>
      {problem ? <Problem>{problem}</Problem> : data ? <Repair id={id} told={data} /> : <Waiting>Opening the repair log...</Waiting>}
    </Page>
  );
}

function Repair({ id, told }: { id: string; told: Told }) {
  const [state, add] = useReducer(withEvent, NOTHING_YET, () => ({ attempts: told.attempts, trying: null, finished: told.repair.finishedAt ? told.repair : null }));
  const [problem, setProblem] = useState<string | null>(null);
  const [lost, setLost] = useState(false);
  const { voice } = useSettings();
  const wasFinished = told.repair.finishedAt !== null;

  useEffect(() => {
    if (wasFinished) return;
    const events = new EventSource(`/api/repairs/${id}/events`);
    events.onopen = () => setLost(false);
    events.onmessage = ({ data }) => {
      const event = JSON.parse(data) as RepairEvent;
      add(event);
      if (event.type === "finished") events.close();
    };
    events.onerror = () => setLost(true);
    return () => events.close();
  }, [id, wasFinished]);

  const item = useLoaded<ShelfItem[]>("/api/shelf").data?.find((each) => each.repairId === id);
  const player = usePlayer(state.attempts, wasFinished ? state.attempts.length : 0);
  const repair = state.finished ?? told.repair;
  const settled = player.done === state.attempts.length;
  const current = state.attempts[Math.min(player.done, state.attempts.length - 1)];
  const shot = !current ? null : player.moment ? (player.moment.show === "nothing" ? null : player.moment.show === "first" ? firstScreen(current) : lastScreen(current)) : restingScreen(best(state.attempts) ?? current);
  const tagged = player.done + (player.moment?.tag ? 1 : 0);

  return (
    <div className="stack-wide">
      <header className="stack">
        <h1>{repair.title}</h1>
        {repair.story && <blockquote className="story">{repair.story}</blockquote>}
        <div className="row">
          {repair.verdict && settled ? <Result verdict={repair.verdict} /> : <span className="result" data-tone="now">{wasFinished ? "Playing the recording" : "Working on it"}</span>}
          {settled && wasFinished && <p>Recorded from a real repair on {new Date(repair.startedAt).toLocaleDateString(undefined, { dateStyle: "long" })}.</p>}
        </div>
        {settled && repair.stopped && <p>{whyStopped(repair.stopped)}</p>}
        <div className="row">
          {settled && (repair.familyUrl || item) && <a className="button" href={repair.familyUrl ?? `/play/${item!.slug}`}>Use it</a>}
          {settled && state.attempts.some((attempt) => attempt.proof) && <a href={`/proof/${id}`}>See the proof</a>}
          {settled && wasFinished && state.attempts.length > 0 && <button type="button" className="quiet" onClick={player.replay}>Watch the repair</button>}
          {!settled && <button type="button" className="quiet" onClick={player.skip}>Skip to the end</button>}
          {!state.finished && <Stop id={id} onProblem={setProblem} />}
        </div>
        {voice && settled && state.finished && <Hear address={`/api/repairs/${id}/report`} />}
        {lost && !state.finished && <Waiting>The connection was lost. Trying again...</Waiting>}
        {problem && <Problem>{problem}</Problem>}
      </header>

      <div className="repair">
        <div className="repair-screen">
          <div className={player.moment?.show === "rewind" ? "rewinding" : undefined} style={{ animationDuration: `${player.moment?.ms ?? 0}ms` }} key={player.moment?.show === "rewind" ? `back-${player.done}` : "screen"}>
            <Screen name={`Screen of attempt ${current?.number ?? 1}`} picture={asPicture(shot)} wait={player.moment ? "" : state.trying ? "Starting the computer..." : "No picture was taken."} />
          </div>
          <p className="caption">{caption(player.moment, current, settled)}</p>
        </div>
        <section aria-label="Attempts">
          <ol className="tags plain" aria-live="polite">
            {state.trying && settled && <TryingTag trying={state.trying} />}
            {state.attempts.slice(0, tagged).toReversed().map((attempt) => <Tag key={attempt.number} attempt={attempt} />)}
          </ol>
          {state.attempts.length === 0 && !state.trying && <Waiting>{state.finished ? "No attempt was made." : "Waiting for the first attempt..."}</Waiting>}
        </section>
      </div>
    </div>
  );
}

const whyStopped = (stopped: NonNullable<RepairRow["stopped"]>) =>
  stopped === "interrupted" ? "Attic was restarted during this repair, so it never finished." : stopped === "failed" ? "Something broke on Attic's side, so this repair never finished." : STOPPED[stopped];
const best = (attempts: Attempt[]) => attempts.findLast((attempt) => attempt.kept);

function caption(moment: Moment | null, attempt: Attempt | undefined, settled: boolean) {
  if (moment?.show === "rewind") return "Rolling back to the clean machine";
  if (moment?.show === "nothing") return "\u00a0";
  if (moment?.show === "first") return "Its first screen";
  if (settled && attempt) return "The best attempt";
  return attempt ? `Attempt ${attempt.number}` : "\u00a0";
}

/** Plays attempts one after another, live ones as they arrive. */
function usePlayer(attempts: Attempt[], startAt: number) {
  const [done, setDone] = useState(startAt);
  const [step, setStep] = useState(0);
  const attempt = attempts[done];
  const failuresBefore = attempts.slice(0, done).filter(({ verdict }) => verdict === "dead").length;
  const moments = attempt ? momentsFor(attempt, failuresBefore).filter(({ show }) => show !== "rewind" || !calm()) : [];
  const moment = moments[step] ?? null;
  const ms = moment?.ms;
  const last = step === moments.length - 1;
  useEffect(() => {
    if (ms === undefined) return;
    const timer = setTimeout(() => {
      setStep(last ? 0 : step + 1);
      if (last) setDone(done + 1);
    }, ms);
    return () => clearTimeout(timer);
  }, [done, step, ms, last]);
  const jump = (to: number) => {
    setStep(0);
    setDone(to);
  };
  return { done, moment, replay: () => jump(0), skip: () => jump(attempts.length) };
}

function Tag({ attempt }: { attempt: Attempt }) {
  return (
    <li className="tag panel">
      <div className="tag-head">
        <h2 className="label">Attempt {attempt.number}</h2>
        <Result verdict={attempt.verdict} />
      </div>
      <p><strong>{attempt.change ? `${changeInWords(attempt.change)}.` : attempt.decidedBy === "start" ? "Started it as it is." : "Tried a new way to save a record."}</strong></p>
      {attempt.decidedBy !== "start" && <p>{DECIDED[attempt.decidedBy]}: {attempt.reason}</p>}
      <p>{whatHappened(attempt)}</p>
      <p className="label">{attempt.kept ? (attempt.verdict === "dead" && attempt.change ? "Kept: it got further" : attempt.change ? "Kept" : "This is where Attic began") : "Rolled back"}, {(attempt.tookMs / 1000).toFixed(1)} s</p>
    </li>
  );
}

function TryingTag({ trying }: { trying: Trying }) {
  return (
    <li className="tag panel">
      <div className="tag-head">
        <h2 className="label">Attempt {trying.number}</h2>
        <span className="result" data-tone="now">Trying</span>
      </div>
      <p><strong>{trying.change ? changeInWords(trying.change) : trying.decidedBy === "start" ? "Starting it as it is" : "Trying a new way to save a record"}</strong></p>
      {trying.decidedBy !== "start" && <p>{DECIDED[trying.decidedBy]}: {trying.reason}</p>}
    </li>
  );
}

/** Only the owner can stop a repair, so only the owner sees the button. */
function Stop({ id, onProblem }: { id: string; onProblem(problem: string): void }) {
  const [mine, setMine] = useState(false);
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    call("/api/owner").then(() => setMine(true), () => {});
  }, []);
  if (!mine) return null;
  return <button type="button" className="quiet" onClick={() => call(`/api/repairs/${id}/stop`, { method: "POST" }).catch((error: Error) => onProblem(error.message))}>Stop after this attempt</button>;
}

export function RepairsPage() {
  const { data, problem } = useLoaded<RepairSummary[]>("/api/repairs");
  return (
    <Page title="Repairs">
      <div className="stack-wide">
        <header className="stack">
          <h1>Repairs</h1>
          <p>Every attempt is written down, with the ones that failed.</p>
        </header>
        {problem ? <Problem>{problem}</Problem> : !data ? <Waiting>Opening the repair log...</Waiting> : data.length === 0 ? <p>No repair has been made public yet.</p> : (
          <ul className="plain shelf">
            {data.map((repair) => <Card key={repair.id} repair={repair} />)}
          </ul>
        )}
      </div>
    </Page>
  );
}

function Card({ repair }: { repair: RepairSummary }) {
  const { id, title, verdict, stopped, startedAt, finishedAt, attempts, rolledBack } = repair;
  const running = finishedAt === null;
  // Nobody knows when an interrupted repair ended.
  const took = running || stopped === "interrupted" ? null : duration(finishedAt - startedAt);
  const tries = attempts === 0 ? (running ? "No attempt has ended yet" : "No attempt was made") : attempts === 1 ? "1 attempt" : `${attempts} attempts`;
  return (
    <li className="panel stack">
      <div className="screen repair-shot">
        {repair.hasScreen ? <img src={`/api/repairs/${id}/screen`} alt={`Screen of ${title}`} loading="lazy" /> : <p className="wait">No picture was taken.</p>}
      </div>
      <h2 className="label"><a href={`/repair/${id}`}>{title}</a></h2>
      <div className="row">
        {verdict ? <Result verdict={verdict} /> : <span className="result" data-tone="now">{running ? "Working on it" : "Not finished"}</span>}
        {!repair.isPublic && <span className="label">Private</span>}
      </div>
      <p>{tries}{attempts > 0 && `, ${rolledBack === 0 ? "none" : rolledBack} rolled back`}.{took && ` It took ${took}.`}</p>
      {stopped && verdict !== "remembers" && <p>{whyStopped(stopped)}</p>}
      <p>{new Date(startedAt).toLocaleDateString(undefined, { dateStyle: "long" })}.{!repair.isPublic && " Only you can see this one."}</p>
      {repair.familyUrl && <p><a className="button" href={repair.familyUrl} aria-label={`Use it: ${title}`}>Use it</a></p>}
    </li>
  );
}

function duration(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  return seconds < 60 ? count(seconds, "second") : [count(Math.floor(seconds / 60), "minute"), seconds % 60 > 0 && count(seconds % 60, "second")].filter(Boolean).join(" ");
}
