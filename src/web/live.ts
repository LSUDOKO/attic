import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyStep } from "../types";

export type Shown = { src: string; width: number; height: number; text: string | null };
export type LiveState = "connecting" | "running" | "reconnecting" | "over" | "refused";
type Keys = { type: "hold"; key: number; down: boolean } | Exclude<KeyStep, { type: "waitFor" }>;

const RETRY_MS = [500, 1_000, 2_000, 4_000, 8_000];

const MINUTE_MS = 60_000;
/** Whole minutes, or null while there is so much time that nobody needs to know. */
export function minutesLeft(endsAt: number | null, now: number): number | null {
  const minutes = endsAt === null ? Infinity : Math.max(1, Math.ceil((endsAt - now) / MINUTE_MS));
  return minutes > 30 ? null : minutes;
}

/** The same, for a page. It changes once a minute. */
export function useMinutesLeft(endsAt: number | null): number | null {
  // Its only use is to draw the page again.
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (endsAt === null || endsAt - Date.now() <= MINUTE_MS) return;
    const timer = setTimeout(() => setNow(Date.now()), ((endsAt - Date.now()) % MINUTE_MS) + 50);
    return () => clearTimeout(timer);
  }, [endsAt, now]);
  return minutesLeft(endsAt, Date.now());
}

/** A connection to one running computer. It comes back by itself after a lost connection. */
export function useLive(query: string) {
  const [state, setState] = useState<LiveState>("connecting");
  const [picture, setPicture] = useState<Shown | null>(null);
  const [ending, setEnding] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [again, setAgain] = useState(0);
  const socket = useRef<WebSocket | null>(null);

  useEffect(() => {
    let left = false;
    let tries = 0;
    let everOpen = false;
    let over = false;
    let timer: ReturnType<typeof setTimeout>;
    let about: Omit<Shown, "src"> | null = null;
    let src = "";
    setState("connecting");
    setEnding(null);
    setEndsAt(null);

    const connect = () => {
      const now = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/live?${query}`);
      now.binaryType = "blob";
      socket.current = now;
      now.onopen = () => {
        everOpen = true;
        tries = 0;
      };
      now.onmessage = ({ data }) => {
        if (data instanceof Blob) {
          // The words about a picture arrive just before the picture itself.
          const old = src;
          src = URL.createObjectURL(data);
          setPicture({ ...about!, src });
          setState("running");
          if (old) setTimeout(() => URL.revokeObjectURL(old), 1_000);
          return;
        }
        const message = JSON.parse(data);
        if (message.type === "picture") about = { width: message.width, height: message.height, text: message.text };
        if (message.type === "hello") setEndsAt(Date.now() + message.leftMs);
        if (message.type === "saved") setSavedAt(new Date());
        if (message.type === "over") {
          over = true;
          setEnding(message.reason);
          setState("over");
        }
      };
      now.onclose = ({ code }) => {
        if (left || over) return;
        if (code === 4001) {
          setEnding("opened elsewhere");
          setState("over");
        } else if (!everOpen || tries >= RETRY_MS.length) setState("refused");
        else {
          setState("reconnecting");
          timer = setTimeout(connect, RETRY_MS[tries++]);
        }
      };
    };
    connect();
    return () => {
      left = true;
      clearTimeout(timer);
      socket.current?.close();
      if (src) URL.revokeObjectURL(src);
    };
  }, [query, again]);

  const send = useCallback((keys: Keys) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(keys));
  }, []);
  return { state, picture, ending, savedAt, endsAt, send, restart: useCallback(() => setAgain((n) => n + 1), []) };
}
