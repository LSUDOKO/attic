/** What capture.cjs writes. */
export type Box = { x: number; y: number; width: number; height: number };
export type Still<Names extends string> = { file: string; width: number; height: number; boxes: Record<Names, Box> };
export type Reel<Marks extends string> = { shots: { at: number; file: string }[]; marks: Record<Marks, number>; ms: number; };
export type Facts = {
  repaired: { title: string; startedAt: number; seconds: number; verdict: string; attempts: { number: number; verdict: string; kept: boolean; decidedBy: string }[]; words: string[] };
  name: string;
  measured: { programs: number; model: string | null; short: number; counts: { verdict: string; before: number; after: number }[] };
};
export type Manifest = {
  facts: Facts;
  home: Still<"title">;
  proof: Still<"title" | "first" | "second">;
  results: Still<"counts" | "every" | "short">;
  repair: Reel<"play" | "second" | "rollback" | "firstScreen" | "done">;
  play: Reel<"typing" | "saved" | "reload" | "back" | "list" | "found"> & { screen: Box };
};
