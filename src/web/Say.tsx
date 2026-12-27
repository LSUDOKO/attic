import { useEffect, useRef, useState } from "react";
import { call, Problem } from "./parts";

const LONGEST_MS = 3 * 60_000;

/** Turns what someone says into text they can still change. Typing works just as well. */
export function Say({ onWords }: { onWords(words: string): void }) {
  const [state, setState] = useState<"ready" | "listening" | "writing">("ready");
  const [problem, setProblem] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  useEffect(() => () => recorder.current?.stream.getTracks().forEach((track) => track.stop()), []);
  if (!("MediaRecorder" in window) || !navigator.mediaDevices) return null;

  const start = async () => {
    setProblem(null);
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
    if (!stream) return setProblem("The microphone isn't available. You can type instead.");
    const parts: Blob[] = [];
    const recording = new MediaRecorder(stream);
    recorder.current = recording;
    const timer = setTimeout(() => recording.stop(), LONGEST_MS);
    recording.ondataavailable = ({ data }) => parts.push(data);
    recording.onstop = async () => {
      clearTimeout(timer);
      for (const track of stream.getTracks()) track.stop();
      setState("writing");
      try {
        const { text } = await call<{ text: string }>("/api/listen", { method: "POST", headers: { "content-type": recording.mimeType || "audio/webm" }, body: new Blob(parts) });
        if (text) onWords(text);
        else setProblem("No words were heard. Try again, or type instead.");
      } catch (error) {
        setProblem((error as Error).message);
      }
      setState("ready");
    };
    recording.start();
    setState("listening");
  };

  return (
    <div className="stack">
      <div className="row">
        <button type="button" className="quiet" disabled={state === "writing"} onClick={() => (state === "listening" ? recorder.current?.stop() : start())}>
          {state === "listening" ? "Stop and write it down" : state === "writing" ? "Writing it down..." : "Say it instead"}
        </button>
        <span role="status">{state === "listening" ? "Listening." : ""}</span>
      </div>
      <p>Your recording goes to Deepgram, which turns it into text. Attic doesn't keep the recording.</p>
      {problem && <Problem>{problem}</Problem>}
    </div>
  );
}

/** Reads the report out. Nothing is fetched before someone asks, because the first time costs money. */
export function Hear({ address }: { address: string }) {
  const [state, setState] = useState<"ready" | "fetching" | "speaking">("ready");
  const [problem, setProblem] = useState<string | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => player.current?.pause(), []);

  const start = async () => {
    setProblem(null);
    setState("fetching");
    const audio = new Audio(address);
    player.current = audio;
    audio.onended = () => setState("ready");
    try {
      await audio.play();
      setState("speaking");
    } catch {
      setProblem("The report can't be read out now. All of it is written on this page.");
      setState("ready");
    }
  };
  const stop = () => {
    player.current?.pause();
    setState("ready");
  };
  return (
    <div className="stack">
      <p><button type="button" className="quiet" disabled={state === "fetching"} onClick={state === "speaking" ? stop : start}>{state === "speaking" ? "Stop reading" : state === "fetching" ? "Fetching the voice..." : "Hear the report"}</button></p>
      {problem && <Problem>{problem}</Problem>}
    </div>
  );
}
