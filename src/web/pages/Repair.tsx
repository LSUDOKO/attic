import { useEffect, useReducer, useRef, useState } from "react";
import type { Attempt } from "../../repair/loop";
import type { RepairRow, RepairSummary } from "../../repair/store";
import type { ShelfItem } from "../../server/shelf";
import { restingScreen, STOPPED } from "../../repair/words";
import { asPicture, captionFor, DECIDED, failuresIn, firstScreen, lastScreen, momentsFor, NOTHING_YET, playedAt, positionOf, type RepairEvent, secondsToPlay, type Trying, whatHappened, whatWasTried, withEvent } from "../attempts";
import { Hear } from "../Say";
import { ART } from "../art";
import { call, Head, Page, Problem, Result, useLoaded, Waiting } from "../parts";
import { growth } from "../Mending";
import { Square } from "../Knit";
import { Screen } from "../Screen";
import { SendToBox } from "../SendToBox";
import { useSettings } from "../settings";

type Told = { repair: RepairRow; attempts: Attempt[] };

export function RepairPage({ id }: { id: string }) {
  const { data, problem } = useLoaded<Told>(`/api/repairs/${id}`);
  return (
    <Page title={data?.repair.title ?? "Repair"}>
      {problem ? <div className="stack"><h1>This repair can't be shown</h1><Problem>{problem}</Problem><p><a className="go" href="/repairs">See every repair</a></p></div> : data ? <Repair id={id} told={data} /> : <Waiting>Opening the repair log...</Waiting>}
    </Page>
  );
}

function Repair({ id, told }: { id: string; told: Told }) {
  const [state, add] = useReducer(withEvent, NOTHING_YET, () => ({ attempts: told.attempts, trying: null, finished: told.repair.finishedAt ? told.repair : null }));
  const [problem, setProblem] = useState<string | null>(null);
  const [lost, setLost] = useState(false);
  const { voice, box } = useSettings();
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
  const { attempts, finished } = state;
  const player = usePlayer(attempts, wasFinished && location.hash !== "#watch" ? attempts.length : 0);
  const repair = finished ?? told.repair;
  const settled = player.done === attempts.length;
  // Someone who opened a finished repair, or asked to see it again, already knows how it ends.
  const known = settled || wasFinished || player.again;
  const current = settled ? best(attempts) ?? attempts.at(-1) : attempts[player.done];
  const { moment } = player;
  const shot = !current ? null : !moment ? restingScreen(current) : moment.show === "nothing" ? null : moment.show === "first" ? firstScreen(current) : lastScreen(current);
  const shown = attempts.slice(0, player.done + (moment?.tag ? 1 : 0));

  // The same story in wool: it grows with what was kept, and a rollback pulls it out again.
  const grown = growth(attempts);
  const earned = grown[player.done - 1]?.after ?? 0;
  const part = !moment ? earned : moment.show === "rewind" ? earned : moment.tag ? Math.max(grown[player.done]!.after, Math.min(0.96, earned + 0.14)) : earned;
  const proved = settled ? current?.proof?.rounds[0]?.token : undefined;
  const pattern = attempts.length ? lastScreen(best(attempts) ?? attempts.at(-1)!) : null;

  return (
    <div className="stack-wide">
      <header className="stack">
        <h1>{repair.title}</h1>
        {repair.story && <blockquote className="story">{repair.story}</blockquote>}
        <div className="row">
          {finished && settled && repair.verdict ? <Result verdict={repair.verdict} />
            : finished && settled ? <span className="result" data-tone="now">Not finished</span>
            : <span className="result" data-tone="now">{wasFinished || player.again ? "Playing the recording" : "Working on it"}</span>}
          {finished && known && <p>Recorded from a real repair on {new Date(repair.startedAt).toLocaleDateString(undefined, { dateStyle: "long" })}.</p>}
        </div>
        {finished && known && attempts.length === 1 && repair.verdict !== null && repair.verdict !== "dead" && <p>It started as it was. Nothing had to be changed.</p>}
        {finished && known && repair.stopped && <p>{whyStopped(repair.stopped)}</p>}
        {finished && known && repair.lastWord && <p>The AI model's reason, in its own words: “{repair.lastWord}”</p>}
        <div className="row">
          {finished && known && (repair.familyUrl || item) && <a className="button" href={repair.familyUrl ?? `/play/${item!.slug}`}>Use it</a>}
          {known && attempts.some((attempt) => attempt.proof) && <a href={`/proof/${id}`}>See the proof</a>}
          {!finished && <Stop id={id} onProblem={setProblem} />}
        </div>
        {/* Only the owner can open a private repair. */}
        {finished && known && !repair.isPublic && <Next repair={repair} />}
        {box && finished && known && !repair.isPublic && (
          <details>
            <summary>Keep the old disk safe in Box</summary>
            <div className="stack">
              <SendToBox address={`/api/repairs/${id}/box`}><p>This sends the files as you brought them, before any repair, to the Box account that belongs to this Attic. Each table also goes as a spreadsheet.</p></SendToBox>
            </div>
          </details>
        )}
        {voice && finished && known && <Hear address={`/api/repairs/${id}/report`} />}
        {lost && !finished && <Waiting>The connection was lost. Trying again...</Waiting>}
        {problem && <Problem>{problem}</Problem>}
      </header>

      <div className="repair">
        <div className="repair-screen">
          {finished && attempts.length > 0 && <Controls player={player} attempts={attempts} />}
          <div
            className={moment?.show === "rewind" ? "rewinding" : undefined} key={moment?.show === "rewind" ? `back-${player.done}` : "screen"}
            style={{ animationDuration: `${moment?.ms ?? 0}ms`, animationPlayState: player.paused ? "paused" : "running" }}
          >
            <Screen name={`Screen of attempt ${current?.number ?? 1}`} picture={asPicture(shot)} wait={moment ? "" : state.trying ? "Starting the computer..." : "No picture was taken."} />
          </div>
          {current && (
            <div className="playing">
              <p className="label" role="status">{positionOf(current, finished ? attempts.length : null)}{settled && (!finished ? ", the best so far" : attempts.length > 1 && current.verdict !== "dead" && ", the best one")}</p>
              <p className="caption">{captionFor(current, moment?.show ?? (current.verdict === "dead" ? "last" : "first"))}</p>
            </div>
          )}
          {finished && pattern && <div className="wool-log"><Square src={asPicture(pattern)!.src} part={part} word={repair.verdict === "remembers" ? proved : null} ms={500} name="The same repair as knitting" /><p className="caption">The same repair in wool. It grows when an attempt helps, and is pulled out again when one is rolled back.{proved && <> The word that proved it is stitched across.</>}</p></div>}
        </div>
        <section className="stack" aria-label="Attempts">
          {finished && attempts.length > 0 && <h2 className="label">{countOf(attempts)}{attempts.length > 1 && " Newest first."}</h2>}
          <ol className="tags plain" aria-live="polite">
            {state.trying && settled && <TryingTag trying={state.trying} />}
            {shown.toReversed().map((attempt) => <Tag key={attempt.number} attempt={attempt} />)}
          </ol>
          {attempts.length === 0 && !state.trying && <Waiting>{finished ? "No attempt was made." : "Waiting for the first attempt..."}</Waiting>}
        </section>
      </div>
    </div>
  );
}

const whyStopped = (stopped: NonNullable<RepairRow["stopped"]>) =>
  stopped === "interrupted" ? "Attic was restarted during this repair, so it never finished." : stopped === "failed" ? "Something broke on Attic's side, so this repair never finished." : STOPPED[stopped];
const best = (attempts: Attempt[]) => attempts.findLast((attempt) => attempt.kept);

const triesIn = (attempts: Attempt[]) => (attempts.length === 1 ? "the attempt" : attempts.length === 2 ? "both attempts" : `all ${attempts.length} attempts`);
function countOf(attempts: Attempt[]) {
  const back = attempts.filter(({ kept }) => !kept).length;
  return `${attempts.length} attempt${attempts.length === 1 ? "" : "s"}, ${back === 0 ? "none" : back} rolled back.`;
}

/** What the owner can do when a repair fell short. */
function Next({ repair: { verdict, stopped } }: { repair: RepairRow }) {
  if (verdict === "remembers" || stopped === "nothing to save") return null;
  return (
    <section className="frame stack form">
      <h2 className="label">What you can do now</h2>
      {stopped === "no way to check saving" || (verdict === "responds" && stopped === "nothing left to try") ? (
        <p>Use it, and write down which keys save a record and which keys find it again. Then bring the disk again and put them under “I know which keys save a record”.</p>
      ) : stopped === "interrupted" || stopped === "failed" ? (
        <p>Your original files were not changed. Bring the disk again to start a new repair.</p>
      ) : stopped === "stopped by the owner" ? (
        <p>Bring the disk again when you want to go on. A new repair starts from the first attempt.</p>
      ) : (
        <p>Read the last words on the screen of each attempt. If they name a file that is missing, look for it on your other disks. If the disk holds more than one program, bring it again and choose another one.</p>
      )}
      <p><a href="/owner">Bring the disk again</a></p>
    </section>
  );
}

type Player = ReturnType<typeof usePlayer>;

/** Plays attempts one after another, live ones as they arrive. */
function usePlayer(attempts: Attempt[], startAt: number) {
  const [done, setDone] = useState(startAt);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [again, setAgain] = useState(false);
  const attempt = attempts[done];
  const moments = attempt ? momentsFor(attempt, failuresIn(attempts.slice(0, done))) : [];
  const moment = moments[step] ?? null;
  const ms = moment?.ms;
  const last = step === moments.length - 1;
  useEffect(() => {
    if (ms === undefined || paused) return;
    const timer = setTimeout(() => {
      setStep(last ? 0 : step + 1);
      if (last) setDone(done + 1);
    }, ms);
    return () => clearTimeout(timer);
  }, [done, step, ms, last, paused]);
  const jump = (to: number, still: boolean) => {
    const target = attempts[to];
    setStep(still && target ? playedAt(target) : 0);
    setDone(to);
    setPaused(still && target !== undefined);
  };
  return {
    done, moment, paused, again,
    replay: () => (setAgain(true), jump(0, false)),
    /** Shows one attempt and waits there. */
    show: (at: number) => jump(at, true),
    skip: () => jump(attempts.length, false),
    pause: () => setPaused(true),
    goOn: () => setPaused(false),
  };
}

function Controls({ player, attempts }: { player: Player; attempts: Attempt[] }) {
  const { done, paused } = player;
  const playing = done < attempts.length;
  // The same button all the time, so that the keyboard doesn't lose its place when the playing starts.
  const main = useRef<HTMLButtonElement>(null);
  const used = useRef(false);
  useEffect(() => {
    // The other buttons go away at the end, and one of them may have had the keyboard.
    if (used.current && !playing && document.activeElement === document.body) main.current?.focus({ preventScroll: true });
  }, [playing]);
  return (
    <div className="row" role="group" aria-label="The recording" onClick={() => void (used.current = true)}>
      <button type="button" className="quiet" ref={main} onClick={!playing ? player.replay : paused ? player.goOn : player.pause}>{!playing ? attempts.length === 1 ? "Watch the attempt" : "Watch the repair" : paused ? "Play on" : "Pause"}</button>
      {playing ? (
        <>
          <button type="button" className="quiet" aria-label="Previous attempt" aria-disabled={done === 0} onClick={() => done > 0 && player.show(done - 1)}>Previous</button>
          <button type="button" className="quiet" aria-label="Next attempt" aria-disabled={done === attempts.length - 1} onClick={() => done < attempts.length - 1 && player.show(done + 1)}>Next</button>
          <button type="button" className="quiet" onClick={player.skip}>Skip to the end</button>
        </>
      ) : <p className="caption">Plays {triesIn(attempts)} in about {secondsToPlay(attempts)} seconds. The waiting is left out.</p>}
    </div>
  );
}

function Tag({ attempt }: { attempt: Attempt }) {
  const { kept, change, verdict, decidedBy } = attempt;
  return (
    <li className={kept ? "tag panel" : "tag frame"}>
      <div className="tag-head">
        <h3>Attempt {attempt.number}</h3>
        <Result verdict={verdict} />
      </div>
      <p><strong>{whatWasTried(attempt)}</strong></p>
      {decidedBy !== "start" && <p>{DECIDED[decidedBy]}: {attempt.reason}</p>}
      <p>{whatHappened(attempt)}</p>
      <p className="label">{!kept ? "\u00ab Rolled back to how it was before" : verdict === "dead" && change ? "Kept: it got further" : change ? "Kept" : decidedBy === "start" ? "This is where Attic began" : "Kept"}, {(attempt.tookMs / 1000).toFixed(1)} s</p>
    </li>
  );
}

function TryingTag({ trying }: { trying: Trying }) {
  return (
    <li className="tag panel">
      <div className="tag-head">
        <h3>Attempt {trying.number}</h3>
        <span className="result" data-tone="now">Trying</span>
      </div>
      <p><strong>{whatWasTried(trying)}</strong></p>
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
        <Head art={ART.unpick}>
          <h1>Repairs</h1>
          <p>Every attempt is written down, with the ones that failed.</p>
        </Head>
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
