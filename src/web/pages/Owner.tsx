import { type DragEvent, lazy, Suspense, useEffect, useRef, useState } from "react";
import type { RepairSummary } from "../../repair/store";
import { BadSteps, readSteps } from "../../repair/words";
import { ART } from "../art";
import { call, Head, Page, Problem, Result, useLoaded, Waiting } from "../parts";
import { Say } from "../Say";
import { useSettings } from "../settings";

const ClerkGate = lazy(() => import("../Clerk"));

type Brought = { id: string; files: number; programs: { path: string; kind: string }[]; main: string | null; leftOut: string[] };

const KINDS: Record<string, string> = {
  "windows-16": "made for early Windows. Attic can't run it yet.",
  "windows-32": "made for Windows. Attic can't run it yet.",
};

export function OwnerPage() {
  return (
    <Page title="Bring a disk">
      <div className="stack-wide">
        <Head art={ART.carry}>
          <h1>Bring a disk</h1>
          <p>Choose the files from the old disk. Attic keeps the originals untouched, works on a copy, and tells you what it finds.</p>
        </Head>
        <Gate><Bring /><YourRepairs /></Gate>
      </div>
    </Page>
  );
}

function Gate({ children }: { children: React.ReactNode }) {
  const { clerkKey } = useSettings();
  if (!clerkKey) return <LocalOwner>{children}</LocalOwner>;
  return <Suspense fallback={<Waiting>Opening the sign-in...</Waiting>}><ClerkGate publishableKey={clerkKey}>{children}</ClerkGate></Suspense>;
}

/** An attic is personal: one owner, one family's disks. A visitor still gets somewhere from here. */
function ForStrangers() {
  return (
    <div className="stack panel">
      <h2>This attic is taken. Yours is free.</h2>
      <p>Each family has its own Attic, so that nobody else's disks are in it. Only the owner of this one can bring a disk here.</p>
      <ul>
        <li><strong>See it work now:</strong> hide a word with Mothilda, or use a program that she mended.</li>
        <li><strong>Mend your own disk:</strong> run Attic on your computer. It takes a few commands and no account.</li>
      </ul>
      <p className="row"><a className="button" href="/#word">Hide a word with her</a><a className="button quiet" href="/shelf">Use an old program</a><a href="https://github.com/LSUDOKO/attic#try-it">Get your own Attic</a></p>
    </div>
  );
}

function LocalOwner({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<"asking" | "owner" | "stranger">("asking");
  useEffect(() => {
    call("/api/owner").then(() => setState("owner"), () => setState("stranger"));
  }, []);
  if (state === "asking") return <Waiting>Checking who you are...</Waiting>;
  if (state === "owner") return children;
  return <ForStrangers />;
}

function Bring() {
  const [disk, setDisk] = useState<Brought | null>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const bring = async (files: [string, File][]) => {
    if (files.length === 0) return;
    setBusy(true);
    setProblem(null);
    const form = new FormData();
    for (const [path, file] of files) form.append(path, file);
    try {
      setDisk(await call<Brought>("/api/disks", { method: "POST", body: form }));
    } catch (error) {
      setProblem((error as Error).message);
    }
    setBusy(false);
  };
  const chosen = (list: FileList | null) => bring([...(list ?? [])].map((file) => [file.webkitRelativePath || file.name, file]));
  const dropped = async (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const entries = [...event.dataTransfer.items].map((item) => item.webkitGetAsEntry()).filter((entry) => entry !== null);
    await bring((await Promise.all(entries.map(filesIn))).flat());
  };

  if (disk) return <Describe disk={disk} startOver={() => setDisk(null)} />;
  return (
    <div className="stack">
      <div className="panel stack drop" data-over={over} onDragOver={(event) => (event.preventDefault(), setOver(true))} onDragLeave={() => setOver(false)} onDrop={dropped}>
        <h2 className="label">Drop a folder, a zip or a floppy image here</h2>
        <div className="row">
          <label className="button">Choose files<input type="file" multiple disabled={busy} onChange={(event) => chosen(event.target.files)} /></label>
          <label className="button">Choose a folder<input type="file" ref={(input) => input?.setAttribute("webkitdirectory", "")} disabled={busy} onChange={(event) => chosen(event.target.files)} /></label>
        </div>
        <p>Up to 50 MB and 2,000 files. Files such as .img are read as floppy disks.</p>
      </div>
      {busy && <Waiting>Reading the disk...</Waiting>}
      {problem && <Problem>{problem}</Problem>}
    </div>
  );
}

function Describe({ disk, startOver }: { disk: Brought; startOver(): void }) {
  const programs = disk.programs.filter(({ kind }) => kind === "dos");
  const others = disk.programs.filter(({ kind }) => kind in KINDS);
  const { model, voice } = useSettings();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [story, setStory] = useState("");

  const start = async (form: FormData) => {
    setBusy(true);
    setProblem(null);
    try {
      const saveKeys = String(form.get("save")).trim();
      const plan = saveKeys && {
        save: readSteps(saveKeys.replaceAll(/\bWORD\b/g, "{{TOKEN}}")), open: readSteps(String(form.get("open"))),
        token: { letters: form.get("letters"), length: Number(form.get("length")) },
      };
      const { id } = await call<{ id: string }>("/api/repairs", {
        method: "POST",
        body: JSON.stringify({ disk: disk.id, program: form.get("program"), title: form.get("title"), story, savesNothing: form.get("saves") === "no", ...(plan && { plan }) }),
      });
      location.href = `/repair/${id}`;
    } catch (error) {
      setProblem(error instanceof BadSteps || error instanceof Error ? error.message : "Something broke.");
      setBusy(false);
    }
  };

  return (
    <div className="stack-wide">
      <section className="frame stack">
        <h2 className="label">What is on the disk</h2>
        <p>{disk.files === 1 ? "1 file" : `${disk.files} files`}, {programs.length === 1 ? "1 DOS program" : `${programs.length} DOS programs`}.</p>
        {others.length > 0 && <ul className="plain">{others.map(({ path, kind }) => <li key={path}><code>{path}</code> is {KINDS[kind]}</li>)}</ul>}
        {disk.leftOut.length > 0 && <details><summary className="label">{disk.leftOut.length} left out</summary><ul>{disk.leftOut.map((each) => <li key={each}>{each}</li>)}</ul></details>}
        <button type="button" className="quiet" onClick={startOver}>Bring another disk</button>
      </section>
      {programs.length === 0 ? <p>There is no DOS program on this disk, so there is nothing to start.</p> : (
        <form className="stack form" onSubmit={(event) => (event.preventDefault(), start(new FormData(event.currentTarget)))}>
          <label><span className="label">Which program was it?</span>
            <select name="program" defaultValue={disk.main ?? undefined}>{programs.map(({ path }) => <option key={path}>{path}</option>)}</select>
          </label>
          <label><span className="label">What did you call it?</span><input type="text" name="title" required maxLength={80} autoComplete="off" /></label>
          <div className="field">
            <label htmlFor="story"><span className="label">What do you remember about it?</span></label>
            <textarea id="story" maxLength={2000} value={story} onChange={(event) => setStory(event.target.value)} aria-describedby="story-help" />
            {voice && <Say onWords={(words) => setStory((before) => [before.trim(), words].filter(Boolean).join(" ").slice(0, 2000))} />}
            <p id="story-help">Whose it was, what it did, what you had to type to start it. {model ? "The AI model reads this when it looks for ideas." : "It is shown with the repair."}</p>
          </div>
          <fieldset className="field">
            <legend className="label">Did it save anything?</legend>
            <label className="choice"><input type="radio" name="saves" value="yes" defaultChecked />Yes, or I'm not sure</label>
            <label className="choice"><input type="radio" name="saves" value="no" />No, like most games</label>
          </fieldset>
          <details>
            <summary className="label">I know which keys save a record</summary>
            <div className="stack">
              <p>Write one key or text on each line. Put WORD where the name of the new record goes. Attic types a random word there and looks for it after a restart.</p>
              <label><span className="label">To save a new record</span><textarea name="save" spellCheck={false} placeholder={"wait Main menu\npress f2\ntype WORD\npress enter"} /></label>
              <label><span className="label">To find it again after a restart</span><textarea name="open" spellCheck={false} placeholder={"wait Main menu\npress f3"} /></label>
              <label><span className="label">What the field accepts</span><select name="letters" defaultValue="any"><option value="any">Letters and digits</option><option value="letters">Letters only</option><option value="digits">Digits only</option></select></label>
              <label><span className="label">How long the word may be</span><select name="length" defaultValue="8">{[6, 7, 8, 10, 12, 16].map((n) => <option key={n}>{n}</option>)}</select></label>
            </div>
          </details>
          {problem && <Problem>{problem}</Problem>}
          <button type="submit" disabled={busy}>{busy ? "Starting..." : "Start the repair"}</button>
        </form>
      )}
    </div>
  );
}

/** What the owner brought. Programs for the shelf were repaired by Attic's own scripts, and they are public. */
function YourRepairs() {
  const { data, problem } = useLoaded<RepairSummary[]>("/api/repairs");
  const [gone, setGone] = useState<string[]>([]);
  const [said, setSaid] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const mine = data?.filter(({ id, isPublic }) => !isPublic && !gone.includes(id));
  const deleted = ({ id, title }: RepairSummary, kept: string | null) => {
    setGone((before) => [...before, id]);
    setSaid([`${title} is deleted.`, kept].filter(Boolean).join(" "));
    heading.current?.focus();
  };
  return (
    <section className="stack" aria-labelledby="your-repairs">
      <h2 id="your-repairs" ref={heading} tabIndex={-1}>Your repairs</h2>
      <p role="status">{said}</p>
      {problem ? <Problem>{problem}</Problem> : !mine ? <Waiting>Looking for your repairs...</Waiting> : mine.length === 0 ? <p>{gone.length > 0 ? "You have no repairs now." : "You have not brought a disk yet."}</p> : (
        <ul className="plain shelf">{mine.map((repair) => <Mine key={repair.id} repair={repair} onDeleted={(kept) => deleted(repair, kept)} />)}</ul>
      )}
    </section>
  );
}

function Mine({ repair, onDeleted }: { repair: RepairSummary; onDeleted(kept: string | null): void }) {
  const { id, title, verdict, finishedAt, startedAt, attempts, rolledBack, familyUrl } = repair;
  const [asking, setAsking] = useState(false);
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ask = (now: boolean) => {
    setAsking(now);
    setAsked(true);
    setProblem(null);
  };
  const remove = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      onDeleted((await call<{ kept: string | null }>(`/api/repairs/${id}`, { method: "DELETE" })).kept);
    } catch (error) {
      setProblem((error as Error).message);
      setBusy(false);
    }
  };
  return (
    <li className="panel stack">
      <h3 className="label"><a href={`/repair/${id}`}>{title}</a></h3>
      {verdict ? <Result verdict={verdict} /> : <span className="result" data-tone="now">{finishedAt === null ? "Working on it" : "Not finished"}</span>}
      <p>{new Date(startedAt).toLocaleDateString(undefined, { dateStyle: "long" })}. {attempts === 1 ? "1 attempt" : `${attempts} attempts`}, {rolledBack} rolled back.</p>
      {asking && <p id={`gone-${id}`}>This deletes {familyUrl ? "the copy of the disk you brought, every attempt, and the family's link with everything typed into it" : "the copy of the disk you brought and every attempt"}. It can't be undone. Working copies on the repair bench stay until later repairs replace them.</p>}
      {/* The keys give each button its own element, so a second press of Enter can't land on a new meaning. */}
      <div className="row">
        {asking ? (
          <>
            <button key="delete" type="button" className="quiet" aria-describedby={`gone-${id}`} onClick={remove}>{busy ? "Deleting..." : "Delete it for good"}</button>
            {!busy && <button key="keep" type="button" className="quiet" autoFocus aria-describedby={`gone-${id}`} onClick={() => ask(false)}>Keep it</button>}
          </>
        ) : (
          <>
            {familyUrl && <a key="use" className="button" href={familyUrl} aria-label={`Use it: ${title}`}>Use it</a>}
            <button key="ask" type="button" className="quiet" autoFocus={asked} aria-label={`Delete: ${title}`} onClick={() => ask(true)}>Delete</button>
          </>
        )}
      </div>
      {problem && <Problem>{problem}</Problem>}
    </li>
  );
}

async function filesIn(entry: FileSystemEntry): Promise<[string, File][]> {
  if (entry.isFile) return [[entry.fullPath.slice(1), await new Promise<File>((done, fail) => (entry as FileSystemFileEntry).file(done, fail))]];
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const all: FileSystemEntry[] = [];
  // A browser hands over a folder in parts of up to 100.
  for (;;) {
    const part = await new Promise<FileSystemEntry[]>((done, fail) => reader.readEntries(done, fail));
    if (part.length === 0) break;
    all.push(...part);
  }
  return (await Promise.all(all.map(filesIn))).flat();
}
