import type { Attempt } from "../repair/loop";
import type { RepairRow } from "../repair/store";
import { changeInWords, stepInWords, STOPPED } from "../repair/words";
import { RESULT, times } from "../voice/report";
import { whatHappened, whatWasTried } from "../web/attempts";

export const README = "READ ME FIRST.txt";
export const MENDED_DISK = "mended disk.zip";
export const SETTINGS = "attic.conf";
export const LISTEN = "Listen first.mp3";

/** What the family said about the disk, as far as it could be used. */
export type Recording = {
  name: string;
  /** More recordings that belong to this disk. Attic listens to one. */
  others: string[];
  /** They lay between the files of the disk, so the mended disk is without them. */
  isTakenOut: boolean;
  heard: string;
  isCut: boolean;
  /** Why it was not used. */
  problem: string | null;
};

export type Findings = {
  /** The name of what the owner dropped, as it is in Box. */
  from: string;
  /** Why nothing could be run. */
  problem: string | null;
  recording: Recording | null;
  /** The result is there to listen to as well. */
  isSpoken: boolean;
  repair: RepairRow | null;
  attempts: Attempt[];
  spreadsheets: string[];
  /** Tables that Attic can't read. */
  unreadable: string[];
  leftOut: string[];
  originalsUnchanged: boolean;
};

/** The program can be used. Whether it was shown to save is another question. */
export const isUsable = (repair: RepairRow | null) => repair?.verdict === "remembers" || repair?.verdict === "responds";
/** The end of the result folder's name, so that the folder alone already tells the truth. */
export const endingFor = (repair: RepairRow | null) =>
  repair?.verdict === "remembers" || repair?.stopped === "nothing to save" ? "mended" : isUsable(repair) ? "runs, saving not proved" : "not mended";
export const isResult = (folder: string) => / - (?:mended|runs, saving not proved|not mended)(?: \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d)?$/.test(folder);

/** What the owner reads first. Code writes it from the log of the repair, so it can't claim anything that didn't happen. */
export function readme({ from, problem, recording, isSpoken, repair, attempts, spreadsheets, unreadable, leftOut, originalsUnchanged }: Findings): string {
  const proof = repair?.verdict === "remembers" ? attempts.findLast(({ kept, verdict }) => kept && verdict === "remembers")?.proof : null;
  // From the log, because a changed setting is not in the list of changes to the disk.
  const changes = attempts.flatMap(({ kept, change }) => (kept && change ? [changeInWords(change)] : []));
  const part = (title: string, lines: string[]) => (lines.length > 0 ? ["", title.toUpperCase(), ...lines] : []);
  return [
    `${from} - what Attic found`,
    ...part("In short", [
      repair?.verdict ? RESULT[repair.verdict] : "It is not mended.",
      problem ?? (repair?.stopped && repair.stopped in STOPPED ? STOPPED[repair.stopped as keyof typeof STOPPED] : ""),
    ].filter(Boolean)),
    ...part("Your recording", recording ? aboutRecording(recording) : []),
    ...part("The proof", proof ? [
      ...proof.rounds.map(({ token }, i) => `${i + 1}. Attic typed the word ${token} and saved it. It threw that computer away, started a new one, and the program showed ${token} again.`),
      "Nobody knew these words before. Attic made them up at random each time.",
    ] : []),
    ...part(`What Attic tried, in ${times(attempts.length, "attempt")}`, attempts.map((attempt) => `${attempt.number}. ${whatWasTried(attempt)} ${whatHappened(attempt)} ${attempt.kept ? "Kept." : "Rolled back."}`)),
    ...part("What is different now", isUsable(repair) ? (changes.length > 0 ? changes.map((change) => `- ${change}.`) : ["Nothing had to be changed."]) : []),
    ...part("How to start it", isUsable(repair) ? howToStart(repair!) : []),
    ...part("What is in this folder", [
      ...(isSpoken ? [`- ${LISTEN}: the result, read out by a computer voice.`] : []),
      ...(isUsable(repair) ? [
        `- ${MENDED_DISK}: your files with the changes above. The test words are not in it.`,
        `- ${SETTINGS}: the settings of the computer that Attic used.`,
      ] : []),
      ...spreadsheets.map((name) => `- ${name}: a table from the disk, for Excel or Google Sheets.`),
      ...unreadable.map((name) => `- There is no spreadsheet of ${name}, because Attic can't read that table.`),
      "- attic-note.json: how Attic remembers that this disk is done. Please leave it here.",
    ]),
    ...part("Files that were left out", leftOut.map((name) => `- ${name}: DOS could not open a name like this.`)),
    ...part("Your original", [
      originalsUnchanged
        ? recording ? "The disk and the recording are exactly as you left them. Attic only read them, and compared their fingerprints in Box again after the repair."
          : "It is exactly as you left it. Attic only read it, and compared its fingerprint in Box again after the repair."
        : "It is not the same in Box any more as when Attic started. Attic only reads it, so someone else changed, moved or deleted it. Attic looks at it again in the next round.",
    ]),
    "",
  ].join("\r\n");
}

function aboutRecording({ name, others, isTakenOut, heard, isCut, problem }: Recording): string[] {
  return [
    ...(problem ? [`Attic did not use ${name}, because ${problem}.`] : [
      `This is what Attic heard in ${name}:`,
      `"${heard}"`,
      ...(isCut ? ["There was more, but Attic uses only this much."] : []),
      "A computer wrote this down, so some words can be wrong. It is only a hint. The result above comes from what the program did.",
    ]),
    ...(others.length > 0 ? [`Attic listens to one recording for each disk. It did not use ${others.join(", ")}.`] : []),
    ...(isTakenOut ? ["The recordings are not on the mended disk. If one of them belongs to the old program, put all the files in a zip. Attic leaves everything in a zip where it is."] : []),
    `To ${problem ? "try again" : "correct it"}, put a new recording in its place. Attic then does this disk again in the next round.`,
  ];
}

function howToStart({ setup }: RepairRow): string[] {
  const { config, changes } = setup!;
  const answers = changes.filter((change) => change.kind === "answerPrompt");
  return [
    "1. Install DOSBox. It is free: https://www.dosbox.com",
    `2. Make a new folder on your computer. Unpack ${MENDED_DISK} into it, and put ${SETTINGS} next to the files.`,
    ...(config.dpmi ? ["   This program also needs CWSDPMI.EXE next to it. It is free: http://sandmann.dotster.com/cwsdpmi/"] : []),
    `3. Open a command window in that folder and type: dosbox -conf ${SETTINGS}`,
    ...answers.map(({ whenScreenHas, keys }) => `   When the screen says "${whenScreenHas}", do what Attic did: ${keys.map(stepInWords).join(", ")}.`),
    "Attic tested the program on its own computer, not on yours.",
  ];
}
