import { useState } from "react";
import type { Sent } from "../../export/box";
import type { ShelfItem } from "../../server/shelf";
import { asPicture } from "../attempts";
import { call, Page, Problem, Result, useLoaded, Waiting } from "../parts";
import { Screen } from "../Screen";
import { useSettings } from "../settings";
import { Machine } from "./Machine";

export function ShelfPage() {
  const { data, problem } = useLoaded<ShelfItem[]>("/api/shelf");
  return (
    <Page title="Try a program">
      <div className="stack-wide">
        <header className="stack">
          <h1>Try a program</h1>
          <p>Old programs that run again. Some needed a repair, and some started as they were. Open one and use it here. You get your own copy of its disk, and it is thrown away when nothing on it has changed for a day.</p>
        </header>
        {problem ? <Problem>{problem}</Problem> : !data ? <Waiting>Looking at the shelf...</Waiting> : data.length === 0 ? <p>The shelf is empty. Programs appear here once one has been repaired.</p> : (
          <ul className="plain shelf boxes">
            {data.map((item) => (
              <li key={item.slug}>
                <article className="carton">
                  <i className="lid" aria-hidden="true" />
                  <i className="spine" aria-hidden="true" />
                  <h2>{item.title}</h2>
                  <div className="panel stack">
                    {item.screen && <Screen name={`First screen of ${item.title}`} picture={asPicture(item.screen)} />}
                    <Result verdict={item.verdict} />
                    <p>{item.what}</p>
                    <p>{item.author}{item.year && `, ${item.year}`}. {item.licence}.</p>
                    <p className="row"><a className="button" href={`/play/${item.slug}`} aria-label={`Use it: ${item.title}`}>Use it</a>{item.repairId && <a href={`/repair/${item.repairId}`} aria-label={`See what Attic did: ${item.title}`}>See what Attic did</a>}</p>
                  </div>
                </article>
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
          {item.repairId && <p><a className="go" href={`/repair/${item.repairId}`}>See what Attic did</a></p>}
        </div>
      )}
    </Page>
  );
}

export function FamilyPage({ name }: { name: string }) {
  const { data, problem } = useLoaded<{ title: string; story: string | null }>(`/api/family?name=${encodeURIComponent(name)}`);
  return (
    <Page title={data?.title ?? "Your computer"} menu={false}>
      {problem ? <div className="stack"><h1>No computer here</h1><Problem>{problem}</Problem><p>Ask the person who sent you this link for a new one.</p></div> : !data ? <Waiting>Finding your disk...</Waiting> : (
        <div className="stack">
          <h1>{data.title}</h1>
          {data.story && <blockquote className="story">{data.story}</blockquote>}
          <Machine query={`family=${encodeURIComponent(name)}`} name={data.title} />
          <Files name={name} />
          <p>Anyone with this link can open this computer. Keep it in the family.</p>
        </div>
      )}
    </Page>
  );
}

type OldFile = { path: string; size: number; table: boolean };

/** Everything on the old disk. The family owns it, so they can always take it with them. */
function Files({ name }: { name: string }) {
  const [files, setFiles] = useState<OldFile[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { box } = useSettings();
  const query = `name=${encodeURIComponent(name)}`;
  const read = () => {
    setProblem(null);
    call<OldFile[]>(`/api/family/files?${query}`).then(setFiles, (error) => setProblem(error.message));
  };
  const link = ({ path }: OldFile, as = "") => `/api/family/file?${query}&path=${encodeURIComponent(path)}${as}`;
  return (
    // Read again each time it opens, because the program may have saved something since.
    <details onToggle={(event) => event.currentTarget.open && read()}>
      <summary>Take your files home</summary>
      <div className="stack">
        <p>These are the files on the old disk, with everything you saved. A table also opens in Excel or another spreadsheet.</p>
        {problem && <Problem>{problem}</Problem>}
        {files && (
          <ul className="plain stack">
            {files.map((file) => (
              <li key={file.path}>
                <a href={link(file)} download>{file.path.replaceAll("/", "\\")}</a> {file.size.toLocaleString("en")} bytes
                {file.table && <> <a href={link(file, "&as=csv")} download>{file.path.split("/").at(-1)} as a spreadsheet</a></>}
              </li>
            ))}
          </ul>
        )}
        {box && files && files.length > 0 && <SendToBox query={query} />}
      </div>
    </details>
  );
}

function SendToBox({ query }: { query: string }) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async () => {
    setSending(true);
    setSent(null);
    setProblem(null);
    try {
      // The answer starts before the files have gone, so a late failure arrives inside it.
      const { done } = await call<{ done?: Sent }>(`/api/family/box?${query}`, { method: "POST" });
      if (!done) throw new Error("Sending stopped half-way. Look in Box to see what arrived.");
      setSent(done);
    } catch (error) {
      setProblem((error as Error).message);
    }
    setSending(false);
  };
  return (
    <>
      <p>You can also put a copy in the Box account that belongs to this Attic. Whoever runs that account can read it.</p>
      <p className="row"><button type="button" aria-disabled={sending} onClick={() => !sending && send()}>Send the files to Box</button></p>
      <div role="status">
        {sending && <p>Sending the files to Box. This can take some minutes.</p>}
        {sent && <p>{sent.sent} of {sent.sent + sent.notSent.length} files went to Box, in a new folder called “{sent.folder}”.</p>}
        {sent && sent.notSent.length > 0 && (
          <>
            <p>These did not go:</p>
            <ul className="plain">{sent.notSent.map(({ name, why }) => <li key={name}>{name}: {why}</li>)}</ul>
          </>
        )}
      </div>
      {problem && <Problem>{problem}</Problem>}
    </>
  );
}
