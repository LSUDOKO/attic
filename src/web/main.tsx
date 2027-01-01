import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ART } from "./art";
import { call, Page, Waiting } from "./parts";
import { AboutPage } from "./pages/About";
import { BoxPage } from "./pages/Box";
import { HomePage } from "./pages/Home";
import { OwnerPage } from "./pages/Owner";
import { ProofPage } from "./pages/Proof";
import { RepairPage, RepairsPage } from "./pages/Repair";
import { ResultsPage } from "./pages/Results";
import { FamilyPage, PlayPage, ShelfPage } from "./pages/Shelf";
import { spinWool } from "./Knit";
import { type PublicSettings, SettingsContext } from "./settings";

const PAGES: [RegExp, (part: string) => React.ReactNode][] = [
  [/^\/$/, () => <HomePage />],
  [/^\/shelf$/, () => <ShelfPage />],
  [/^\/play\/([a-z0-9-]+)$/, (slug) => <PlayPage slug={slug} />],
  [/^\/repairs$/, () => <RepairsPage />],
  [/^\/repair\/([a-f0-9-]{36})$/, (id) => <RepairPage id={id} />],
  [/^\/proof\/([a-f0-9-]{36})$/, (id) => <ProofPage id={id} />],
  [/^\/results$/, () => <ResultsPage />],
  [/^\/box$/, () => <BoxPage />],
  [/^\/about$/, () => <AboutPage />],
  [/^\/family\/([a-z0-9-]+)$/, (name) => <FamilyPage name={name} />],
  [/^\/owner$/, () => <OwnerPage />],
];

function App() {
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    call<PublicSettings>("/api/settings").then((settings) => {
      setSettings(settings);
      if (settings.sentryDsn) import("./errors").then(({ startReports }) => startReports(settings.sentryDsn!), () => {});
    }, (error: Error) => setProblem(error.message));
  }, []);
  if (problem) return <Page title="Attic"><div className="stack"><h1>Attic can't open</h1><p role="alert">{problem}</p><p><a href="">Try again</a></p></div></Page>;
  if (!settings) return <main className="page"><Waiting>Opening the attic...</Waiting></main>;
  for (const [address, page] of PAGES) {
    const found = location.pathname.match(address);
    if (found) return <SettingsContext value={settings}>{page(found[1] ?? "")}</SettingsContext>;
  }
  return <Page title="Nothing here"><div className="stack"><img className="asleep" src={ART.asleep} width={760} height={760} alt="Mothilda, asleep on a ball of wool." /><h1>There is no page at this address</h1><p><a href="/">Go to the start</a></p></div></Page>;
}

spinWool();
createRoot(document.getElementById("root")!).render(<App />);
