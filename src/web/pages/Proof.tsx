import type { Attempt } from "../../repair/loop";
import type { ProofRound } from "../../repair/proof";
import type { RepairRow } from "../../repair/store";
import { stepInWords } from "../../repair/words";
import type { Evidence, KeyStep } from "../../types";
import { asPicture } from "../attempts";
import { ART } from "../art";
import { Head, Page, Problem, Result, useLoaded, Waiting } from "../parts";
import { Screen } from "../Screen";

type Told = { repair: RepairRow; attempts: Attempt[] };

export function ProofPage({ id }: { id: string }) {
  const { data, problem } = useLoaded<Told>(`/api/repairs/${id}`);
  const attempt = data?.attempts.findLast((attempt) => attempt.proof);
  return (
    <Page title={data ? `Proof for ${data.repair.title}` : "Proof"}>
      {problem ? <div className="stack"><h1>This proof can't be shown</h1><Problem>{problem}</Problem><p><a className="go" href="/repairs">See every repair</a></p></div> : !data ? <Waiting>Opening the proof...</Waiting> : (
        <div className="stack-wide">
          <Head art={ART.look}>
            <h1>Proof for {data.repair.title}</h1>
            <p>Attic makes up a random word and types it into the program. Then it throws that computer away, starts a new one from the disk, and looks for the word. It does this twice. Code checks each step, and the AI model never sees the word.</p>
            <div className="row">
              {attempt && <Result verdict={attempt.verdict} />}
              <a href={`/repair/${id}`}>See the whole repair</a>
            </div>
          </Head>
          {attempt?.proof ? attempt.proof.rounds.map((round, i) => <Round key={i} number={i + 1} round={round} plan={attempt.proof!.plan} />)
            : <p>No proof was tried for this program. That is why Attic doesn't say it remembers.</p>}
        </div>
      )}
    </Page>
  );
}

function Round({ number, round, plan }: { number: number; round: ProofRound; plan: { save: KeyStep[]; open: KeyStep[] } }) {
  const typed = plan.save.map((step) => (step.type === "text" ? { ...step, text: step.text.replace("{{TOKEN}}", round.token) } : step));
  return (
    <section className="stack" aria-labelledby={`round-${number}`}>
      <h2 id={`round-${number}`}>Round {number}: {round.token}</h2>
      {round.failed ? <Problem>{round.failed}</Problem> : <p><span className="result" data-tone="proved"><span aria-hidden="true">{"\u221a"}</span>Found again after the restart</span></p>}
      <div className="rounds">
        <Side round={number} title="Before the restart" evidence={round.save} steps={typed} word={round.token} files />
        {round.open && <Side round={number} title="After the restart, on a new computer" evidence={round.open} steps={plan.open} word={round.token} />}
      </div>
    </section>
  );
}

function Side({ round, title, evidence, steps, word, files }: { round: number; title: string; evidence: Evidence; steps: KeyStep[]; word: string; files?: boolean }) {
  return (
    <div className="stack">
      <h3>{title}</h3>
      <Screen name={title} picture={asPicture(evidence.screens.at(-1) ?? null)} mark={word} wait="No picture was taken." />
      <details>
        <summary className="label">The exact keys<span className="hidden"> in round {round}, {title.toLowerCase()}</span></summary>
        <ol>{steps.map((step, i) => <li key={i}>{capital(stepInWords(step))}{i >= evidence.stepsDone ? " (never got this far)" : ""}</li>)}</ol>
      </details>
      {files && <p>Files that changed on the disk: {evidence.filesChanged.join(", ") || "none"}.</p>}
    </div>
  );
}

const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);
