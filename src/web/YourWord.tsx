import { useEffect, useId, useRef, useState } from "react";
import type { ShelfItem } from "../server/shelf";
import type { WordRun, WordStep } from "../server/word";
import { ART } from "./art";
import { asPicture } from "./attempts";
import { Square } from "./Knit";
import { call, Problem } from "./parts";
import { Say } from "./Say";
import { Screen } from "./Screen";
import { Hooray } from "./Seam";
import { useSettings } from "./settings";

const ASK_MS = 1_000;
const SAYS: Record<WordStep["name"], [doing: string, done: string]> = {
  typed: ["Typing your word into the old program", "She typed your word"],
  saved: ["Saving it, with the program's own keys", "The program saved it"],
  "thrown away": ["Throwing that computer away", "She threw the computer away"],
  started: ["Starting a new computer with only the disk", "A new computer started, with only the disk"],
  opened: ["Opening what was saved", "She opened what was saved"],
  found: ["Looking for your word", "She found your word"],
};
/** These refuse the fewest ordinary words, because a word that is on the disk already proves nothing. */
const FIRST = ["fed", "bwbasic", "doszip", "mined"];

/** A visitor picks a word, and sees it saved in a real old program and found again on a new computer. */
export function YourWord({ shelf }: { shelf: ShelfItem[] }) {
  const able = shelf.filter(({ verdict, repairId }) => verdict === "remembers" && repairId);
  const { voice } = useSettings();
  const [slug, setSlug] = useState(() => (FIRST.map((name) => able.find((each) => each.slug === name)).find(Boolean) ?? able[0])?.slug ?? "");
  const [word, setWord] = useState("");
  const [run, setRun] = useState<WordRun | null>(null);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const help = useId();
  const stage = useRef<HTMLDivElement>(null);
  const running = run?.state === "running";

  // Only while a word is on its way. The server sleeps when nobody asks it anything.
  useEffect(() => {
    if (!run || run.state !== "running") return;
    const timer = setTimeout(() => call<WordRun>(`/api/words/${run.id}`).then(setRun, (error: Error) => (setProblem(error.message), setRun(null))), ASK_MS);
    return () => clearTimeout(timer);
  }, [run]);

  if (able.length === 0) return null;
  const hide = async () => {
    setAsking(true);
    setProblem(null);
    setRun(null);
    try {
      const { id } = await call<{ id: string }>(`/api/shelf/${slug}/word`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ word: word.trim() }) });
      setRun(await call<WordRun>(`/api/words/${id}`));
      if (stage.current!.getBoundingClientRect().bottom > innerHeight) stage.current!.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } catch (error) {
      setProblem((error as Error).message);
    }
    setAsking(false);
  };
  const now = run?.steps.find(({ state }) => state === "running");
  const isGone = now?.name === "thrown away" || (now?.name === "started" && now.screens.length === 0);
  const screen = run?.steps.flatMap(({ screens }) => screens).at(-1) ?? null;
  const chosen = able.find((each) => each.slug === slug)!;

  return (
    <div className="your-word">
      <form className="stack" onSubmit={(event) => (event.preventDefault(), hide())}>
        <label><span className="label">Your word</span>
          <input type="text" value={word} onChange={(event) => setWord(event.target.value.replace(/[^A-Za-z]/g, "").slice(0, 8).toUpperCase())} required minLength={3} maxLength={8} autoComplete="off" spellCheck={false} placeholder="GRANDMA" aria-describedby={help} disabled={running} />
        </label>
        <p id={help} className="caption">3 to 8 letters. No other visitor sees it, and it is forgotten after ten minutes.</p>
        {voice && <Say oneWord onWords={setWord} disabled={running} />}
        <label><span className="label">Hide it in</span>
          <select value={slug} onChange={(event) => setSlug(event.target.value)} disabled={running}>{able.map((each) => <option key={each.slug} value={each.slug}>{each.title}</option>)}</select>
        </label>
        <button type="submit" disabled={asking || running}>{running ? "She is at work..." : run ? "Hide another word" : "Hide my word"}</button>
        {problem && <Problem>{problem}</Problem>}
      </form>
      <div className="stack" ref={stage}>
        <div className="word-screen" data-gone={isGone}>
          {isGone && screen && <img className="thrown" src={asPicture(screen)!.src} alt="" />}
          {run?.state === "found" && <Hooray />}
          {!run && !asking ? (
            <div className="word-idle"><img src={ART.look} width={760} height={760} alt="Mothilda looks through a magnifying glass." /></div>
          ) : run && !running && run.state === "found" && screen ? (
            <Square src={asPicture(screen)!.src} part={1} word={run.word} ms={900} name={`The last screen as a knitted square, with the word ${run.word}`} />
          ) : (
            <Screen name="The old program" quiet picture={isGone ? null : asPicture(screen)} mark={run?.word} wait={isGone ? "That computer is gone. Only the disk is left." : "Starting an old computer..."} />
          )}
        </div>
        {run ? (
          <ol className="plain word-steps">
            {run.steps.map(({ name, state, atMs }) => (
              <li key={name} data-state={state}>{state === "done" ? SAYS[name][1] : SAYS[name][0]}{state === "failed" && ": it ended here"}{atMs !== null && <span> {(atMs / 1000).toFixed(1)} s</span>}</li>
            ))}
          </ol>
        ) : <p className="caption">{chosen.title} is a real DOS program. We start a computer for you, and you see every step.</p>}
        <p role="status" className="word-answer">{run?.answer ?? ""}</p>
      </div>
    </div>
  );
}
