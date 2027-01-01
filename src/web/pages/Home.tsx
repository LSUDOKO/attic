import { type ReactNode, useEffect, useRef } from "react";
import type { Evaluation } from "../../../corpus/evaluate";
import type { Attempt } from "../../repair/loop";
import type { RepairRow } from "../../repair/store";
import type { ShelfItem } from "../../server/shelf";
import { asPicture } from "../attempts";
import { Computer } from "../Computer";
import { arrive } from "../motion";
import { Page, Problem, Result, useLoaded, Waiting } from "../parts";
import { Screen } from "../Screen";
import { tally } from "./Results";

export function HomePage() {
  const { data, problem } = useLoaded<ShelfItem[]>("/api/shelf");
  // A program with a real story comes first. Until there is one, the first program that was proved.
  const item = data?.find((each) => each.story) ?? data?.find((each) => each.verdict === "remembers") ?? data?.[0];
  return (
    <Page title="Attic">
      <div className="stack-wide">
        <div className="hero">
          <div className="stack">
            <h1 className="big">{item?.story?.headline ?? "The old program still runs"}</h1>
            {item?.story ? (
              <blockquote className="story"><p>{item.story.words}</p><footer>{item.story.who}</footer></blockquote>
            ) : (
              <p className="story">A family's billing software. A school project. A game somebody wrote. The disk survived, but no computer opens it any more. Attic finds out what the program needs, starts it again, and keeps it at a private link.</p>
            )}
            <p className="row">
              {item && <a className="button" href={`/play/${item.slug}`}>Use it</a>}
              {item?.repairId && <a href={`/repair/${item.repairId}#watch`}>Watch the repair</a>}
            </p>
          </div>
          <div className="stack">
            {problem ? <Problem>{problem}</Problem> : (
              <Computer power={item?.screen ? "on" : data ? "off" : "starting"} warm={Boolean(item?.screen)}>
                {item?.screen ? <Screen name={`First screen of ${item.title}`} picture={asPicture(item.screen)} /> : <Screen name={data ? "Empty shelf" : "Loading"} picture={null} wait={data ? "No program is on the shelf yet." : "Looking for the disk..."} />}
              </Computer>
            )}
            {item && <p className="caption">{item.title}: {item.what}</p>}
          </div>
        </div>
        {item?.repairId && <Evidence id={item.repairId} title={item.title} />}
        <Steps />
        <Part>
          <h2>What Attic can say about a program</h2>
          <ul className="plain verdicts">
            <li><Result verdict="dead" /><p>It crashed, froze or went back to DOS.</p></li>
            <li><Result verdict="starts" /><p>Its own screen came up and stayed.</p></li>
            <li><Result verdict="responds" /><p>The screen changed when a key was pressed.</p></li>
            <li><Result verdict="remembers" /><p>A random word was still there after a full restart. Only then does Attic say it works.</p></li>
          </ul>
        </Part>
        <Totals />
        <Part>
          <h2>Bring your own disk</h2>
          <p>This part is for the owner of this Attic, and it needs sign-in. The owner brings the files from an old disk, says what they remember about the program, and watches the repair.</p>
          <p><a className="go" href="/owner">Go to the owner's page</a></p>
        </Part>
      </div>
    </Page>
  );
}

/** A part of this page that swings into place when a visitor gets to it. */
function Part({ children }: { children: ReactNode }) {
  const part = useRef<HTMLElement>(null);
  useEffect(() => arrive(part.current!), []);
  return <section className="stack" ref={part}>{children}</section>;
}

const STEPS = [
  ["Run it", "Attic starts the program on a copy of the disk. The files that arrived are never changed."],
  ["Judge it", "Fixed rules in code look at the screen and the disk, and say how far the program got. A model is never asked."],
  ["Roll back", "If it fell short, the disk goes back to how it was before that attempt."],
  ["Change one thing", "A known fix comes first. After that a model may suggest something, if one is set up, or Attic guesses and says so. A change is kept only if the program gets further."],
  ["Ask for proof of life", "Attic saves a random word in the program, throws that computer away, and looks for the word on a new one. It does this twice."],
] as const;

function Steps() {
  return (
    <Part>
      <h2>How Attic repairs a program</h2>
      <ol className="plain steps">
        {STEPS.map(([name, words]) => <li key={name}><h3>{name}</h3><p>{words}</p></li>)}
      </ol>
      <p>It goes round until the program passes, or until it has nothing left to try. The limit is 12 attempts or 10 minutes. Every attempt is written down, with the ones that failed.</p>
    </Part>
  );
}

function Totals() {
  const { data, problem } = useLoaded<Evaluation>("/api/results");
  const { counts = [] } = data ? tally(data.rows) : {};
  const total = data?.rows.length;
  return (
    <Part>
      <h2>Measured on free programs</h2>
      {problem ? <Problem>{problem}</Problem> : !data ? <Waiting>Reading the results...</Waiting> : (
        <>
          <p>Attic was run on {total} free DOS programs, first with ordinary settings{data.model ? ", then with its known fixes, and then with an AI model as well." : " and then with its known fixes. No model has been measured yet."}</p>
          <ul className="plain verdicts">
            {counts.filter(([verdict]) => verdict === "dead" || verdict === "remembers").toReversed().map(([verdict, before, after, withModel]) => (
              <li key={verdict}><Result verdict={verdict} /><p>{before} of {total} with ordinary settings.<br />{after} of {total} with known fixes.{withModel !== null && <><br />{withModel} of {total} with a model too.</>}</p></li>
            ))}
          </ul>
        </>
      )}
      <p><a className="go" href="/results">See every result, with the ones that fell short</a></p>
    </Part>
  );
}

function Evidence({ id, title }: { id: string; title: string }) {
  const { data } = useLoaded<{ repair: RepairRow; attempts: Attempt[] }>(`/api/repairs/${id}`);
  const attempt = data?.attempts.findLast((each) => each.verdict === "remembers");
  const round = attempt?.proof?.rounds[0];
  if (!round?.open) return data === null ? <Waiting>Opening the proof...</Waiting> : null;
  return (
    <Part>
      <h2>How we know {title} works</h2>
      <p>Attic made up the word <kbd>{round.token}</kbd> and typed it into the program. Then it threw that computer away and started a new one from the disk. The word was there.</p>
      <div className="rounds">
        <div className="stack"><Screen name="Before the restart" picture={asPicture(round.save.screens.at(-1) ?? null)} mark={round.token} /><p className="caption">Before the restart</p></div>
        <div className="stack"><Screen name="After the restart" picture={asPicture(round.open.screens.at(-1) ?? null)} mark={round.token} /><p className="caption">After the restart, on a new computer</p></div>
      </div>
      <p><a className="go" href={`/proof/${id}`}>See every key and both rounds</a></p>
    </Part>
  );
}
