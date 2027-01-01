import { type ReactNode, useEffect, useState } from "react";
import type { Verdict } from "../types";
import { WoolColours } from "./Screen";

/** The pieces that every page is made of. */

const PAGES = [["/", "Attic"], ["/shelf", "Try a program"], ["/repairs", "Repairs"], ["/results", "Results"], ["/owner", "Bring a disk"]] as const;

const SECTIONS: Record<string, string> = { play: "/shelf", repair: "/repairs", proof: "/repairs" };

/** `wide` is for a page that lays itself out from edge to edge. */
export function Page({ title, children, menu = true, wide = false }: { title: string; children: ReactNode; menu?: boolean; wide?: boolean }) {
  useEffect(() => {
    document.title = title === "Attic" ? title : `${title} | Attic`;
  }, [title]);
  const here = location.pathname;
  const section = SECTIONS[here.split("/")[1]!];
  return (
    <>
      <WoolColours />
      <a className="skip" href="#content">Skip to the page</a>
      {menu && (
        <nav aria-label="Main">
          <ul>
            {PAGES.map(([href, name]) => (
              <li key={href}><a href={href} aria-current={here === href ? "page" : section === href ? "true" : undefined}>{name}</a></li>
            ))}
          </ul>
        </nav>
      )}
      {!wide && <div className="ribbon" aria-hidden="true" />}
      <main id="content" tabIndex={-1}>{wide ? children : <div className="page">{children}</div>}</main>
      <footer className="foot">
        {wide && <span className="foot-name" aria-hidden="true">Attic</span>}
        <p>Attic's licence is GPL-2.0, because it is built on the <code>emulators</code> package from js-dos.</p>
        {/* A family's own disk is not on the shelf, and it is not free to share. */}
        {menu && <p>Every program on the shelf is free to share, and its licence is shown there.</p>}
        <p><a className="go" href="/about">What Attic keeps, and its limits</a></p>
      </footer>
    </>
  );
}

/** The top of a page, with Mothilda doing what the page is about. */
export function Head({ art, children }: { art: string; children: ReactNode }) {
  return <header className="head"><div className="stack">{children}</div><img src={art} width={760} height={760} alt="" /></header>;
}

const RESULTS: Record<Verdict, { mark: string; words: string; tone: string }> = {
  dead: { mark: "x", words: "Did not start", tone: "failed" },
  starts: { mark: "-", words: "Started", tone: "now" },
  responds: { mark: "\u00bb", words: "Answers the keyboard", tone: "now" },
  remembers: { mark: "\u221a", words: "Remembers", tone: "proved" },
};

/** Never colour alone: every result has a mark and words too. */
export function Result({ verdict }: { verdict: Verdict }) {
  const { mark, words, tone } = RESULTS[verdict];
  return <span className="result" data-tone={tone}><span aria-hidden="true">{mark}</span>{words}</span>;
}

export const Problem = ({ children }: { children: ReactNode }) => <p className="error" role="alert">{children}</p>;
export const Waiting = ({ children }: { children: ReactNode }) => <p role="status">{children}</p>;

/** What the server said, or the plain words for why it couldn't. */
export async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init).catch(() => {
    throw new Error("Attic can't be reached. Check the connection and try again.");
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? "Something broke on our side.");
  return body as T;
}

export type Loaded<T> = { data: T | null; problem: string | null };

export function useLoaded<T>(path: string): Loaded<T> {
  const [state, setState] = useState<Loaded<T>>({ data: null, problem: null });
  useEffect(() => {
    let current = true;
    setState({ data: null, problem: null });
    call<T>(path).then(
      (data) => current && setState({ data, problem: null }),
      (error: Error) => current && setState({ data: null, problem: error.message }),
    );
    return () => void (current = false);
  }, [path]);
  return state;
}
