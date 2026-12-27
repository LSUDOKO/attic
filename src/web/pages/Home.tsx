import type { Attempt } from "../../repair/loop";
import type { RepairRow } from "../../repair/store";
import type { ShelfItem } from "../../server/shelf";
import { asPicture } from "../attempts";
import { Page, Problem, Result, useLoaded, Waiting } from "../parts";
import { Screen } from "../Screen";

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
              {item?.repairId && <a href={`/repair/${item.repairId}`}>Watch the repair</a>}
            </p>
          </div>
          <div className="stack">
            {problem ? <Problem>{problem}</Problem> : !data ? <Screen name="Loading" picture={null} wait="Looking for the disk..." /> : item?.screen ? <Screen name={`First screen of ${item.title}`} picture={asPicture(item.screen)} /> : <Screen name="Empty shelf" picture={null} wait="No program is on the shelf yet." />}
            {item && <p className="caption">{item.title}: {item.what}</p>}
          </div>
        </div>
        {item?.repairId && <Evidence id={item.repairId} title={item.title} />}
        <section className="stack">
          <h2>What Attic can say about a program</h2>
          <ul className="plain verdicts">
            <li><Result verdict="dead" /><p>It crashed, froze or went back to DOS.</p></li>
            <li><Result verdict="starts" /><p>Its own screen came up and stayed.</p></li>
            <li><Result verdict="responds" /><p>The screen changed when a key was pressed.</p></li>
            <li><Result verdict="remembers" /><p>A random word was still there after a full restart. Only then does Attic say it works.</p></li>
          </ul>
        </section>
      </div>
    </Page>
  );
}

function Evidence({ id, title }: { id: string; title: string }) {
  const { data } = useLoaded<{ repair: RepairRow; attempts: Attempt[] }>(`/api/repairs/${id}`);
  const attempt = data?.attempts.findLast((each) => each.verdict === "remembers");
  const round = attempt?.proof?.rounds[0];
  if (!round?.open) return data === null ? <Waiting>Opening the proof...</Waiting> : null;
  return (
    <section className="stack">
      <h2>How we know {title} works</h2>
      <p>Attic made up the word <kbd>{round.token}</kbd> and typed it into the program. Then it threw that computer away and started a new one from the disk. The word was there.</p>
      <div className="rounds">
        <div className="stack"><Screen name="Before the restart" picture={asPicture(round.save.screens.at(-1) ?? null)} mark={round.token} /><p className="caption">Before the restart</p></div>
        <div className="stack"><Screen name="After the restart" picture={asPicture(round.open.screens.at(-1) ?? null)} mark={round.token} /><p className="caption">After the restart, on a new computer</p></div>
      </div>
      <p><a href={`/proof/${id}`}>See every key and both rounds</a></p>
    </section>
  );
}
