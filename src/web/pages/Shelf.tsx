import type { ShelfItem } from "../../server/shelf";
import { asPicture } from "../attempts";
import { Page, Problem, Result, useLoaded, Waiting } from "../parts";
import { Screen } from "../Screen";
import { Machine } from "./Machine";

export function ShelfPage() {
  const { data, problem } = useLoaded<ShelfItem[]>("/api/shelf");
  return (
    <Page title="Try a program">
      <div className="stack-wide">
        <header className="stack">
          <h1>Try a program</h1>
          <p>Old programs that Attic started again. Open one and use it here. You get your own copy of its disk, and it is thrown away a day after your last visit.</p>
        </header>
        {problem ? <Problem>{problem}</Problem> : !data ? <Waiting>Looking at the shelf...</Waiting> : data.length === 0 ? <p>The shelf is empty. Programs appear here once one has been repaired.</p> : (
          <ul className="plain shelf">
            {data.map((item) => (
              <li key={item.slug} className="panel stack">
                {item.screen && <Screen name={`First screen of ${item.title}`} picture={asPicture(item.screen)} />}
                <h2 className="label">{item.title}</h2>
                <Result verdict={item.verdict} />
                <p>{item.what}</p>
                <p>{item.author}{item.year && `, ${item.year}`}. {item.licence}.</p>
                <p className="row"><a className="button" href={`/play/${item.slug}`} aria-label={`Use it: ${item.title}`}>Use it</a>{item.repairId && <a href={`/repair/${item.repairId}`} aria-label={`How it was repaired: ${item.title}`}>How it was repaired</a>}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Page>
  );
}

export function PlayPage({ slug }: { slug: string }) {
  const { data, problem } = useLoaded<ShelfItem[]>("/api/shelf");
  const item = data?.find((each) => each.slug === slug);
  return (
    <Page title={item?.title ?? "Try a program"}>
      {problem ? <Problem>{problem}</Problem> : !data ? <Waiting>Looking for the disk...</Waiting> : !item ? (
        <div className="stack"><h1>That program isn't on the shelf</h1><p><a href="/shelf">See what is there</a></p></div>
      ) : (
        <div className="stack">
          <h1>{item.title}</h1>
          <p>{item.hint}</p>
          <Machine query={`shelf=${encodeURIComponent(slug)}`} name={item.title} instead={item.repairId && <a href={`/repair/${item.repairId}`}>Watch the recorded repair instead</a>} />
          <p>A visit lasts up to 10 minutes. {item.verdict === "remembers" ? "What you save is still here when you come back today." : "Attic has not proved that this program can save anything."}</p>
        </div>
      )}
    </Page>
  );
}

export function FamilyPage({ name }: { name: string }) {
  const { data, problem } = useLoaded<{ title: string }>(`/api/family?name=${encodeURIComponent(name)}`);
  return (
    <Page title={data?.title ?? "Your computer"} menu={false}>
      {problem ? <div className="stack"><h1>No computer here</h1><Problem>{problem}</Problem></div> : !data ? <Waiting>Finding your disk...</Waiting> : (
        <div className="stack">
          <h1>{data.title}</h1>
          <Machine query={`family=${encodeURIComponent(name)}`} name={data.title} />
          <p>Anyone with this link can open this computer. Keep it in the family.</p>
        </div>
      )}
    </Page>
  );
}
