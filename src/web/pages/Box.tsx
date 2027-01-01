import { useState } from "react";
import type { roundsFor } from "../../server/rounds";
import { ART } from "../art";
import { call, Head, Page, Problem, Result, useLoaded, Waiting } from "../parts";
import { useSettings } from "../settings";

type Shown = ReturnType<typeof roundsFor>[number];
type Rounds = { running: boolean; /** Only the owner is told. */ folder?: string; rounds: Shown[] };

const day = (at: number) => new Date(at).toLocaleString("en", { dateStyle: "long", timeStyle: "short" });
const time = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)} seconds` : `${Math.round(ms / 60_000)} min`);

export function BoxPage() {
  const { box, voice } = useSettings();
  const { data, problem } = useLoaded<Rounds>("/api/box/rounds");
  return (
    <Page title="Old disks in, mended disks out">
      <div className="stack-wide">
        <Head art={ART.box}>
          <h1>Old disks in, mended disks out</h1>
          <p>You keep using Box as you do now. Drop an old disk in one folder. Mothilda takes a copy, mends it, and puts the result next to it.</p>
        </Head>
        <section className="stack">
          <h2>One round, step by step</h2>
          <ol className="plain proof-steps">
            {STEPS.map(([name, words]) => <li key={name}><h3>{name}</h3><p>{words}</p></li>)}
          </ol>
        </section>
        <section className="pair">
          <div className="stack">
            <h2>What she puts back</h2>
            <dl className="facts wide">
              {(voice ? [...BACK, SPOKEN] : BACK).map(([name, words]) => <div key={name}><dt><code>{name}</code></dt><dd>{words}</dd></div>)}
            </dl>
          </div>
          <div className="stack panel">
            {voice && <><h3>Tell her what you remember</h3>
            <p>Put a voice note next to the disk, with the same name: “Shop.zip” and “Shop.m4a”. Or put it in the disk's folder. She listens before she starts, and the report says what she heard. Visitors never see it. The recording goes to Deepgram, which turns it into text.</p></>}
            <h3>It doesn't only convert files</h3>
            <p>A file converter gives you the old data in a new form. She makes the old <strong>program</strong> start, types a word into it, saves, and finds that word again on a new computer.</p>
            <p>If she can't, the name of the folder says so: “runs, saving not proved” or “not mended”.</p>
          </div>
        </section>
        <section className="stack">
          <h2>Rounds so far</h2>
          {problem ? <Problem>{problem}</Problem> : !data ? <Waiting>Asking...</Waiting> : <Log {...data} isConnected={Boolean(box)} />}
        </section>
      </div>
    </Page>
  );
}

const STEPS = [
  ["She looks in the folder", "New disks only. She knows a disk by the fingerprint that Box gives each file."],
  ["She takes a copy", "And checks it against that fingerprint, so nothing got lost on the way."],
  ["She mends the copy", "With the same tries, the same rollbacks and the same proof as everywhere else."],
  ["She checks yours again", "Your own files must have the same fingerprint as before. She can't change or delete them."],
] as const;
const BACK = [
  ["READ ME FIRST.txt", "What was wrong, what she changed, and the proof. In plain words."],
  ["mended disk.zip", "The disk, with the changes that helped."],
  ["attic.conf", "The settings that the program needs, for DOSBox on your own computer."],
  ["One .csv for each table", "Your old records, ready for a spreadsheet."],
] as const;
const SPOKEN = ["Listen first.mp3", "The result, read out. Only when you left a voice note."] as const;

function Log({ rounds: before, running, folder, isConnected }: Rounds & { isConnected: boolean }) {
  const [rounds, setRounds] = useState(before);
  const [busy, setBusy] = useState(running);
  const [problem, setProblem] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const { done } = await call<{ done?: Shown }>("/api/box/round", { method: "POST" });
      if (!done) throw new Error("The round stopped half-way. Look in Box to see what arrived.");
      setRounds((all) => [done, ...all]);
    } catch (error) {
      setProblem((error as Error).message);
    }
    setBusy(false);
  };
  return (
    <>
      {folder !== undefined && isConnected && (
        <div className="panel stack">
          <p>Put a zip, a floppy image or a folder in the Box folder <strong>{folder}</strong>. One round takes two disks at most, and can take some minutes.</p>
          <p><button type="button" disabled={busy} onClick={start}>{busy ? "She is looking..." : "Do a round now"}</button></p>
        </div>
      )}
      {problem && <Problem>{problem}</Problem>}
      <div role="status">{busy && <p>A round is running. You can close this page. The result goes to Box.</p>}</div>
      {rounds.length === 0 && <p>{isConnected ? "No round yet. She looks in the folder every night." : "Box isn't connected to this Attic, so there are no rounds yet."}</p>}
      {rounds.map((round) => (
        <article key={round.id} className="panel stack">
          <h3>{day(round.startedAt)}</h3>
          <p>{round.disks.length + round.privateDisks === 0 ? "Nothing new in the folder." : `It took ${time(round.tookMs)}.`}{round.waiting > 0 && ` ${round.waiting} more for the next round.`}</p>
          {round.problem && <p>{round.problem}</p>}
          {round.disks.length > 0 && <div className="round-disks">{round.disks.map((disk, i) => (
            <div key={i} className="stack">
              <h4>{disk.title}</h4>
              <p className="row">{disk.verdict ? <Result verdict={disk.verdict} /> : <span className="result" data-tone="failed">Not opened</span>}{disk.repairId && <a href={`/repair/${disk.repairId}`}>See every try</a>}</p>
              {disk.writtenBack.length > 0 && <><p>Put back in Box:</p><ul>{disk.writtenBack.map((name) => <li key={name}>{name}</li>)}</ul></>}
              <p>{disk.originalsUnchanged === null ? "Box didn't answer at the end, so the originals could not be checked again." : disk.originalsUnchanged ? "The originals have the same fingerprint as before." : "The originals in Box changed during the round. Attic has no way to change them, so somebody else did."}</p>
            </div>
          ))}</div>}
          {folder === undefined && round.privateDisks > 0 && <p>{round.privateDisks === 1 ? "One more disk" : `${round.privateDisks} more disks`} in this round {round.privateDisks === 1 ? "is" : "are"} a family's own, so {round.privateDisks === 1 ? "it isn't" : "they aren't"} shown.</p>}
        </article>
      ))}
    </>
  );
}
