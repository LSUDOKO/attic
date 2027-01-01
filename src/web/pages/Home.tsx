import type { Evaluation } from "../../../corpus/evaluate";
import type { RepairSummary } from "../../repair/store";
import type { ShelfItem } from "../../server/shelf";
import { ART } from "../art";
import { asPicture } from "../attempts";
import { KNITTED, Square, Sweater, Wall } from "../Knit";
import { Mending } from "../Mending";
import { Page, Problem, useLoaded, Waiting } from "../parts";
import { Screen } from "../Screen";
import { YourWord } from "../YourWord";

export function HomePage() {
  const { data, problem } = useLoaded<ShelfItem[]>("/api/shelf");
  // A program with a real story comes first. Until there is one, the first program that was proved.
  const item = data?.find((each) => each.story) ?? data?.find((each) => each.verdict === "remembers") ?? data?.[0];
  const canHide = Boolean(data?.some(({ verdict, repairId }) => verdict === "remembers" && repairId));
  return (
    <Page title="Attic" wide>
      <Wall title={item?.story?.headline ?? "Moths eat holes. This one mends them."} className="hero">
        <div className="hero-words stack">
          {item?.story ? (
            <blockquote className="story"><p>{item.story.words}</p><footer>{item.story.who}</footer></blockquote>
          ) : (
            <p className="story">Mothilda lives in the attic, with your family's old computer disks. She gets the program on them running again, checks that it still saves, and keeps it at a private link.</p>
          )}
          <p className="row">
            <a className="button" href={canHide ? "#word" : "#mending"}>{canHide ? "Hide a word with her" : "Watch her mend one"}</a>
            {item && <a className="button quiet" href={`/play/${item.slug}`}>Use an old program</a>}
          </p>
        </div>
        <div className="hero-computer">
          <img className="dressed" src={ART.computer} width={1536} height={1024} alt="" />
          <div className="dressed-glass">
            {problem ? <Problem>{problem}</Problem> : item?.screen ? <Screen name={`First screen of ${item.title}`} picture={asPicture(item.screen)} /> : <Screen name={data ? "Empty shelf" : "Loading"} picture={null} wait={data ? "No program is on the shelf yet." : "Looking for the disk..."} />}
          </div>
          <img className="hero-moth" src={ART.moth} width={900} height={900} alt="Mothilda, a knitted moth with gold reading glasses and a darning needle." />
        </div>
      </Wall>

      {data && canHide && (
        <section className="word-section" id="word">
          <div className="page stack">
            <h2>Hide a word with her</h2>
            <p>Pick any word. She types it into a real old program, saves it, and throws the whole computer away. Then she starts a new one and looks for your word.</p>
            <YourWord shelf={data} />
          </div>
        </section>
      )}

      <div className="page stack-wide">
        <section className="pair">
          <div className="stack">
            <h2>The disk survived. The computer didn't.</h2>
            <p>A shop's billing software. A school project. A game somebody's uncle wrote. The files are still fine, but nothing opens them any more.</p>
            <p>Others can copy the files off. Mothilda wants the <strong>program</strong> back: the same screens, the same keys, and your family's records still in it.</p>
          </div>
          <img src={ART.floppy} width={700} height={700} alt="A floppy disk with a knitted bandage and a mustard button." loading="lazy" />
        </section>
      </div>

      <section className="band-section" id="mending">
        <div className="page stack">
          <h2>Watch her mend one</h2>
          <p>This is a real repair, and every try is in it. A try that helps adds rows. A try that doesn't is pulled out again, and the disk goes back to how it was.</p>
          <RealRepair />
        </div>
      </section>

      <div className="page stack-wide">
        <section className="stack">
          <h2>She doesn't say it works. She proves it.</h2>
          <ol className="plain proof-steps">
            {PROOF.map(([name, words]) => <li key={name}><h3>{name}</h3><p>{words}</p></li>)}
          </ol>
          <p>Plain code checks every step, twice. An AI model may suggest what to try, but it never decides, and it never sees the word.</p>
        </section>
        <Totals />
        {data && data.length > 0 && (
          <section className="stack">
            <h2>Mended, and yours to try</h2>
            <p>Free programs from the 1980s and later. Open one in your browser and type on it.</p>
            <ul className="plain squares">
              {data.slice(0, 6).map((each) => (
                <li key={each.slug}><a href={`/play/${each.slug}`}>
                  <Square src={asPicture(each.screen)?.src ?? null} part={KNITTED[each.verdict]} word={each.slug.toUpperCase().slice(0, 9)} ms={0} name={`The first screen of ${each.title}, knitted`} />
                  <span>{each.title}</span>
                </a></li>
              ))}
            </ul>
            <p><a className="go" href="/shelf">See the whole shelf</a></p>
          </section>
        )}
      </div>

      <section className="box-section">
        <div className="page pair">
          <div className="stack">
            <h2>Put the old disk in Box. Go to bed.</h2>
            <p>You don't have to learn anything new. Drop the old disk in a Box folder called Attic. Mothilda finds it, mends it, and puts these next to it:</p>
            <ul>
              <li>the disk, mended</li>
              <li>every old table as a spreadsheet</li>
              <li>a letter that says what was wrong, what she changed, and the proof</li>
            </ul>
            <p>She never changes the disk you put there. She checks that at the end, too.</p>
            <p><a className="button" href="/box">See how the Box folder works</a></p>
          </div>
          <img src={ART.box} width={800} height={800} alt="A cardboard box from an attic, full of floppy disks, with a knitted blue ribbon." loading="lazy" />
        </div>
      </section>

      <div className="page stack-wide">
        <section className="pair last">
          <img src={ART.carry} width={760} height={760} alt="Mothilda flying, with a folder of old disks in her arms." loading="lazy" />
          <div className="stack">
            <h2>Why a moth?</h2>
            <p>In 1947 a moth got stuck in a computer at Harvard. Somebody taped it into the log book, under the words “first actual case of bug being found”. Mothilda has been making up for it ever since.</p>
            <p className="row"><a className="button" href="/owner">Bring your own disk</a><a href="/about">What Attic keeps, and its limits</a></p>
          </div>
        </section>
      </div>
    </Page>
  );
}

const PROOF = [
  ["She makes up a word", "A random one, so it can't be on the disk already."],
  ["She types it in and saves", "With the old program's own keys, like you would."],
  ["She throws the computer away", "The whole machine. Only the disk is left."],
  ["She looks for the word", "On a new computer. If it's there, the program remembers."],
] as const;

/** The public repair with the most attempts that ended well. It shows the most. */
function RealRepair() {
  const { data, problem } = useLoaded<RepairSummary[]>("/api/repairs");
  if (problem) return <Problem>{problem}</Problem>;
  if (!data) return <Waiting>Finding the knitting...</Waiting>;
  const repair = data.filter(({ isPublic, verdict }) => isPublic && verdict === "remembers").sort((a, b) => b.attempts - a.attempts)[0];
  return repair ? <Mending id={repair.id} /> : <p>No repair has been made public yet.</p>;
}

function Totals() {
  const { data, problem } = useLoaded<Evaluation>("/api/results");
  return (
    <section className="stack">
      <h2>Thirty old programs, one ugly sweater</h2>
      <p>We ran Attic on 30 free DOS programs that other people wrote. Each patch is one of them. A hole means it didn't start. A heart means it was proved to save.</p>
      {problem ? <Problem>{problem}</Problem> : !data ? <Waiting>Reading the results...</Waiting> : <Sweater rows={data.rows} />}
      <p><a className="go" href="/results">See every result, with the ones that fell short</a></p>
    </section>
  );
}
