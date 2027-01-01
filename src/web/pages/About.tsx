import type { ReactNode } from "react";
import { ART } from "../art";
import { Head, Page } from "../parts";
import { useSettings } from "../settings";

const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="stack"><h2>{title}</h2>{children}</section>;
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

/** Every sentence here says what the code does. Change them together. */
export function AboutPage() {
  const { limits, model, voice, sentryDsn, clerkKey, role } = useSettings();
  return (
    <Page title="What Attic keeps, and its limits">
      <div className="stack-wide limits">
        <Head art={ART.asleep}>
          <h1>What Attic keeps, and its limits</h1>
          <p>What happens to a visitor's work and to a family's disk, what is sent to other companies, and what Attic can't do.</p>
        </Head>

        <section className="frame stack">
          <h2 className="label">On this Attic now</h2>
          <dl className="facts">
            <dt>AI model</dt><dd>{model ? "Set up" : "Not set up"}</dd>
            <dt>Voice</dt><dd>{voice ? "On" : "Off"}</dd>
            <dt>Error reports</dt><dd>{sentryDsn ? "On" : "Off"}</dd>
          </dl>
        </section>

        <Part title="When you try a program">
          <p>You get your own copy of the program's disk. What you save goes on that copy, and other visitors don't see it.</p>
          <p>A cookie with a random number tells Attic which copy is yours. It lasts 24 hours from your first page. After that you get a new copy.</p>
          <p>Attic looks once an hour for old copies. It throws yours away when nothing on it has changed for 24 hours and it isn't running.</p>
          <p>Attic counts requests by network address, to stop one visitor from using everything. The addresses stay in memory and are not written to the disk.</p>
        </Part>

        <Part title="Limits for visitors">
          <dl className="facts">
            <dt>One visit</dt><dd>{count(limits.visitMinutes, "minute")}</dd>
            <dt>One day</dt><dd>{count(limits.visitsPerDay, "visit")}, for all visitors together</dd>
            <dt>At once</dt><dd>{count(limits.machines, "old computer")}, for everybody together</dd>
          </dl>
          <p>When your time is up, the page says “The time for this visit is up. Your work is saved.” You can switch the computer on again, and that counts as a new visit.</p>
          <p>When every computer is taken, it says “All computers are in use.” When the day's visits are used up, it says “Too many computers were started today.” The day starts again at midnight UTC.</p>
          <p>You can have one computer at a time. Opening a second program switches the first one off, after saving its disk.</p>
        </Part>

        <Part title="When the owner brings a disk">
          <p>Only the owner of this Attic can bring a disk{clerkKey ? ", after signing in through Clerk" : ""}. The files are kept as they arrived and marked read-only. Before a repair starts, Attic checks that none of them has changed. Repairs work on a copy.</p>
          <p>A repair makes at most {count(limits.attempts, "attempt")} and gets {count(limits.repairMinutes, "minute")}. Only the owner can read its log.</p>
          <p>If the program starts and answers the keyboard, the family gets a computer of their own, with a copy of the disk and a private link. The link ends in 32 random letters and digits. There is no sign-in: anyone who has the link can use the computer, change what is on it and download its files.</p>
          <p>The family can take every file on the disk home from that page. A dBASE table can also be downloaded as a CSV file for a spreadsheet. Each time it is switched on, the family's computer runs for up to {count(limits.familyHours, "hour")}. Their copy is not thrown away after a day.</p>
          <p>The owner can delete a repair. That removes the copy of the disk they brought, every attempt, and the family's computer with everything typed into it. Working copies on the repair bench stay until later repairs replace them.</p>
        </Part>

        <Part title="The AI model">
          <p><strong>{role === "family" ? "This computer only runs your program. It makes no repairs, so it asks no AI model."
            : model ? "An AI model is set up on this Attic. It is asked during a repair, when no known fix fits."
            : "No AI model is set up on this Attic. Repairs use a list of known fixes and some guesses, and nothing is sent to a model."}</strong></p>
          <p>{model ? "The model is sent" : "When one is set up, it is sent"} what was seen during the repair: the words on the program's screens, or a picture if a screen isn't text, the names of files and programs on the disk, the settings, and the earlier attempts. It also gets what the owner wrote about the program. This goes to Anthropic. The files are not sent, but a screen can show what is in them, such as a customer's name.</p>
          <p>The model has no tools. It can't open a file, run a program or visit an address. It answers with one change from a fixed list, or with the keys that should save a record and find it again, or it gives up. Any other answer is thrown away.</p>
          <p>Code decides whether a program works. To test saving, code types a random word that it makes itself, after the keys have been chosen. So the model can't know the word when it chooses them, and every test uses a new one. If a test fails, the word that was typed is replaced before the screens are sent to the model.</p>
        </Part>

        <Part title="Voice">
          <p><strong>{voice ? "Voice is on here." : "Voice is off here, so no sound is recorded and none is sent."}</strong> Typing always works.</p>
          <p>{voice ? "The owner" : "When it is on, the owner"} can say what they remember about a disk, and a visitor can say the word they want to hide. The recording goes to Deepgram, which turns it into text. Attic doesn't keep the recording. A visitor gets only the word back.</p>
          <p>{voice ? "The owner" : "When it is on, the owner"} can also leave a voice note next to a disk in Box. Attic then sends it to Deepgram in the next round, without asking again. It keeps the words with the repair, and writes them in the report in Box. The AI model reads them too. Visitors never see them: a disk with a voice note is always private.</p>
          <p>The report of a repair can also be read out, and a round does that by itself for a disk with a voice note. Its text goes to Deepgram, and Attic keeps the sound file so that it is made only once. Every request asks Deepgram not to use it for training its models.</p>
        </Part>

        <Part title="Error reports">
          <p><strong>{sentryDsn ? "Error reports are on here. They go to Sentry." : "Error reports are off here, so none are sent. When they are on, they go to Sentry."}</strong></p>
          <p>A report says what kind of error it was, when it happened, and where in Attic's own code. Attic takes out the error's message and everything else. That leaves out what was on the screen, the names of files on a disk, and the address of the page.</p>
          <p>An error in the page is reported straight from your browser to Sentry.</p>
        </Part>

        <Part title="Memory and Box">
          <p>The owner can connect two more services. Both are off until they do.</p>
          <p>With a memory, Attic writes down what got past a failure, and which keys saved a record in a program, each with the words on that screen. Later repairs look up the most similar screen. The random word of the proof is never written down. This goes to Pinecone. Unless the owner allows more, only repairs of the public shelf programs are sent, and nothing from a disk the owner brought.</p>
          <p>With Box, the owner can send the files they brought to their own Box account, from the page of a finished repair. Where the family's computer has Box too, the family's page has a button that sends the files on their disk to that same account. Nothing goes until someone presses it.</p>
        </Part>
        <Part title="What Attic can't do">
          <ul className="stack">
            <li>It runs DOS programs only. It recognises Windows programs, and says that it can't run them yet.</li>
            <li>It doesn't get around copy protection. The AI model is told not to suggest it.</li>
            <li>The page sends keys and shows pictures. It sends no mouse and plays no sound, and neither has been tested.</li>
            <li>“Print this screen” prints what the screen shows. It isn't the old program's own printing.</li>
          </ul>
        </Part>

        <Part title="Licence">
          <p>Attic's licence is GPL-2.0. It is built on the <code>emulators</code> package from js-dos. The programs on the shelf belong to their authors, and each has its licence next to it on <a href="/shelf">the shelf</a>.</p>
        </Part>
      </div>
    </Page>
  );
}
