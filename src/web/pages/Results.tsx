import type { ReactNode } from "react";
import type { Evaluation, Result as Measured, Row } from "../../../corpus/evaluate";
import type { StopReason } from "../../repair/loop";
import { STOPPED } from "../../repair/words";
import { VERDICTS } from "../../types";
import { ART } from "../art";
import { Sweater } from "../Knit";
import { Head, Page, Problem, Result, useLoaded, Waiting } from "../parts";

const RUNS: ((row: Row) => Measured | null)[] = [(row) => row.defaults, (row) => row.fixes, (row) => row.agent];
const NAMES = ["Ordinary settings", "Known fixes only", "With a model"];

/** How many programs reached each verdict in each run, best verdict first. `null` means that the run was never made. */
export function tally(rows: Row[]) {
  const count = (test: (result: Measured, row: Row) => boolean) =>
    RUNS.map((run) => (rows.some(run) ? rows.filter((row) => run(row) && test(run(row)!, row)).length : null));
  return {
    counts: VERDICTS.toReversed().map((verdict) => [verdict, ...count((result) => result.verdict === verdict)] as const),
    goal: count((result, row) => result.verdict === row.goal),
  };
}

const orNot = (value: ReactNode) => value ?? "not run";

export function ResultsPage() {
  const { data, problem } = useLoaded<Evaluation>("/api/results");
  return (
    <Page title="Measured results">
      <div className="stack-wide">
        <Head art={ART.moth}>
          <h1>Measured results</h1>
          <p>Attic was run on free DOS programs that other people wrote. This is every result, with the ones that fell short.</p>
        </Head>
        {problem ? <Problem>{problem}</Problem> : !data ? <Waiting>Reading the results...</Waiting> : data.rows.length === 0 ? <p>Nothing has been measured yet.</p> : <Measurements {...data} />}
      </div>
    </Page>
  );
}

function Measurements({ ranAt, engine, computer, model, rows }: Evaluation) {
  const { counts, goal } = tally(rows);
  const nothingToSave = rows.filter((row) => row.goal === "responds").length;
  const last = (row: Row) => row.agent ?? row.fixes;
  const short = rows.filter((row) => last(row).verdict !== row.goal);
  const modelSpoke = short.some((row) => last(row).lastWord);
  return (
    <>
      <section className="stack">
        <h2>How far {rows.length} programs got</h2>
        <p>Each patch is one program. A hole means it didn't start, and a small hole that it only started. A heart means it was proved to save.</p>
        <Sweater rows={rows} />
        <Table
          name="How many programs reached each result" columns={["Result", ...NAMES]}
          rows={[
            ...counts.map(([verdict, ...numbers]) => ({ key: verdict, cells: [<Result verdict={verdict} />, ...numbers.map(orNot)] })),
            { key: "goal", cells: [<strong>Got as far as it could</strong>, ...goal.map(orNot)] },
          ]}
        />
        <p>{nothingToSave} of the programs are games or tools with nothing to save, so “Answers the keyboard” is as far as they can get. The other {rows.length - nothingToSave} can only pass by remembering.</p>
        <p>You can <a href="/shelf">try some of these programs</a>, or <a href="/repairs">see how they were repaired</a>.</p>
      </section>

      <section className="stack">
        <h2>How it was measured</h2>
        <dl className="facts">
          <dt>Date</dt><dd>{new Date(ranAt).toLocaleDateString(undefined, { dateStyle: "long" })}</dd>
          <dt>Computer</dt><dd>{computer}, {engine}</dd>
          <dt>Model</dt><dd>{model ?? "not run"}</dd>
        </dl>
        <p>The programs come from the FreeDOS project and were chosen before Attic had run any of them. “Ordinary settings” is the first attempt, with nothing changed. “With a model” is the known fixes and a model together. The model suggests, and code still decides.</p>
        <p>These numbers are not from a blind test. In the first run, 1 program remembered. After it we corrected or added the keys for saving in six programs, and changed the emulator code and the known fixes because of what we had seen. Then we measured again.{model && " Before the model was measured, we watched it work on six of these programs and made its instructions clearer, so its column isn't blind either."}</p>
      </section>

      <section className="stack">
        <h2>Every program</h2>
        <Table
          name="Every program" columns={["Program", "Best possible", ...NAMES]}
          rows={rows.map((row) => ({
            key: row.id,
            cells: [row.title, row.goal === "remembers" ? "Remembers" : "Answers the keyboard", ...RUNS.map((run) => orNot(run(row) && <Result verdict={run(row)!.verdict} />))],
          }))}
        />
      </section>

      <section className="stack">
        <h2>Where it fell short</h2>
        {short.length === 0 ? <p>Nowhere.</p> : (
          <>
            <p>{short.length} of {rows.length} programs. “What was seen” is what the save check found, or the last words on the program's own screen.</p>
            <Table
              name="Where it fell short" columns={["Program", "Reached", "What stopped it", "What was seen", ...(modelSpoke ? ["What the model said"] : [])]}
              rows={short.map((row) => {
                const { verdict, stopped, why, lastWord } = last(row);
                return { key: row.id, cells: [row.title, <Result verdict={verdict} />, STOPPED[stopped as StopReason] ?? stopped, why ? <code>{why}</code> : "No words that Attic could read.", ...(modelSpoke ? [lastWord ?? "-"] : [])] };
              })}
            />
          </>
        )}
      </section>
    </>
  );
}

/** Becomes one block for each row on a phone. The roles are written out because a browser forgets them when the display changes. */
function Table({ name, columns, rows }: { name: string; columns: string[]; rows: { key: string; cells: ReactNode[] }[] }) {
  return (
    <table className="measured" role="table" aria-label={name}>
      <thead role="rowgroup"><tr role="row">{columns.map((column) => <th key={column} role="columnheader" scope="col">{column}</th>)}</tr></thead>
      <tbody role="rowgroup">
        {rows.map(({ key, cells: [first, ...rest] }) => (
          <tr key={key} role="row">
            <th role="rowheader" scope="row">{first}</th>
            {rest.map((cell, at) => <td key={columns[at + 1]} role="cell"><span className="column" aria-hidden="true">{columns[at + 1]}</span><span>{cell}</span></td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
