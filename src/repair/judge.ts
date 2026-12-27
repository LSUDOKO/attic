import type { Evidence, Verdict } from "../types";
import { Proof } from "./proof";

/** Code sets the verdict from what it saw. Nothing a model says is read here. */
export function judge(evidence: Evidence, proof: Proof | null = null): Verdict {
  if (evidence.exitedToPrompt || evidence.hung || !evidence.stayed) return "dead";
  // `instanceof` keeps out anything that was only written to look like a proof, and a proof made on another machine.
  const real = proof instanceof Proof && proof.isFor(evidence) ? proof : null;
  if (real?.passed) return "remembers";
  return evidence.answeredTo || real?.answered ? "responds" : "starts";
}
