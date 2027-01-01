import { type ReactNode, useState } from "react";
import type { Sent } from "../export/box";
import { call, Problem } from "./parts";

/** Puts every file of a disk in a new Box folder. The words above the button are the caller's. */
export function SendToBox({ address, children }: { address: string; children: ReactNode }) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async () => {
    setSending(true);
    setSent(null);
    setProblem(null);
    try {
      // The answer starts before the files have gone, so a late failure arrives inside it.
      const { done } = await call<{ done?: Sent }>(address, { method: "POST" });
      if (!done) throw new Error("Sending stopped half-way. Look in Box to see what arrived.");
      setSent(done);
    } catch (error) {
      setProblem((error as Error).message);
    }
    setSending(false);
  };
  return (
    <>
      {children}
      <p className="row"><button type="button" aria-disabled={sending} onClick={() => !sending && send()}>Send the files to Box</button></p>
      <div role="status">
        {sending && <p>Sending the files to Box. This can take some minutes.</p>}
        {sent && <p>{sent.sent} of {sent.sent + sent.notSent.length} files went to Box, in a new folder called “{sent.folder}”.</p>}
        {sent && sent.notSent.length > 0 && (
          <>
            <p>These did not go:</p>
            <ul className="plain">{sent.notSent.map(({ name, why }) => <li key={name}>{name}: {why}</li>)}</ul>
          </>
        )}
      </div>
      {problem && <Problem>{problem}</Problem>}
    </>
  );
}
