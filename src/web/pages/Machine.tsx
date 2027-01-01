import { type KeyboardEvent, type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import type { KEY_NAMES } from "../../types";
import { Computer, type Power, useGlassWidth } from "../Computer";
import { keyNumber } from "../keys";
import { type LiveState, type Shown, useLive, useMinutesLeft } from "../live";
import { OriginalColours, Screen } from "../Screen";

const POWER: Record<LiveState, Power> = { connecting: "starting", running: "on", reconnecting: "lost", over: "off", refused: "off" };

const ENDINGS: Record<string, string> = {
  "program ended": "The program has ended, as if you had left it for the day. Your work is saved.",
  "time limit": "The time for this visit is up. Your work is saved.",
  stopped: "The computer was switched off. Your work is saved.",
  "opened elsewhere": "You opened another program, so this one was switched off. Your work is saved.",
  "not answering": "The old program stopped answering. What it saved before that is still there.",
  crashed: "The computer crashed. What the program saved before that is still there.",
  "could not start": "The computer did not start.",
  limit: "Too many computers were started today. You can still watch the recorded repair.",
  "could not save": "Attic could not write to the disk, so it switched the computer off. The last changes may be missing.",
  full: "All computers are in use.",
};

const TOUCH_KEYS: [string, (typeof KEY_NAMES)[number]][] = [
  ["Esc", "escape"], ["Tab", "tab"], ["\u2190", "left"], ["\u2191", "up"], ["\u2193", "down"], ["\u2192", "right"], ["Enter", "enter"],
  ["F1", "f1"], ["F2", "f2"], ["F3", "f3"], ["F4", "f4"], ["F5", "f5"], ["F6", "f6"], ["F7", "f7"], ["F8", "f8"], ["F9", "f9"], ["F10", "f10"],
];
const KEY_WORDS: Record<string, string> = { "\u2190": "Left", "\u2191": "Up", "\u2193": "Down", "\u2192": "Right" };

/** What must fit in the window above and below the old screen: the line that says how to leave it, and the edge of the case. */
const SPARE = 96;

/** A running computer: its screen, and every way to type on it. */
export function Machine({ query, name, instead }: { query: string; name: string; instead?: ReactNode }) {
  const { state, picture, ending, savedAt, endsAt, send: sendKeys, restart } = useLive(query);
  const whole = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const typing = useRef<HTMLTextAreaElement>(null);
  const down = useRef(new Set<number>());
  const [focused, setFocused] = useState(false);
  // After Shift+Esc the Tab key goes past the old computer, which would keep it.
  const [left, setLeft] = useState(false);
  const [typedAt, setTypedAt] = useState<Date | null>(null);
  const live = state === "running" || state === "reconnecting";
  const minutes = useMinutesLeft(live ? endsAt : null);

  const send: typeof sendKeys = (keys) => {
    if (!typedAt) setTypedAt(new Date());
    sendKeys(keys);
  };
  const letGo = () => {
    for (const key of down.current) send({ type: "hold", key, down: false });
    down.current.clear();
  };
  // A key let go in another window never tells us.
  useEffect(() => {
    window.addEventListener("blur", letGo);
    return () => window.removeEventListener("blur", letGo);
  });
  const started = state === "running";
  // Before the screen is painted, so that the first key a visitor presses isn't lost.
  useLayoutEffect(() => {
    if (!started) return;
    area.current?.focus({ preventScroll: true });
    if (area.current!.getBoundingClientRect().bottom > window.innerHeight) whole.current?.scrollIntoView();
  }, [started]);

  const { filled, escapes, fill, leave } = useFullWindow(whole, () => area.current?.focus({ preventScroll: true }));
  const glass = useGlassWidth(picture, SPARE);
  // What to do next is written on the page, not on the old computer's screen.
  useEffect(() => {
    if (!live) leave();
  }, [live]);

  const onKey = (event: KeyboardEvent, isDown: boolean) => {
    if (event.code === "Escape" && event.shiftKey) {
      if (isDown) {
        letGo();
        leave();
        flushSync(() => setLeft(true));
        area.current?.blur();
        document.getElementById("after-machine")?.focus();
      }
      event.preventDefault();
      return;
    }
    const key = keyNumber(event.code);
    // The Windows and Command keys belong to the visitor's own computer.
    if (key === null || event.metaKey) return;
    event.preventDefault();
    if (isDown && event.repeat) return;
    if (isDown) down.current.add(key);
    else down.current.delete(key);
    send({ type: "hold", key, down: isDown });
  };

  // Phone keyboards don't say which key was pressed, only what was typed.
  const onTyped = (event: InputEvent) => {
    event.preventDefault();
    if (event.inputType === "deleteContentBackward") send({ type: "key", key: "backspace" });
    else if (event.inputType === "insertLineBreak") send({ type: "key", key: "enter" });
    else for (const [i, line] of (event.data ?? "").split("\n").entries()) {
      if (i > 0) send({ type: "key", key: "enter" });
      const plain = line.replaceAll("\u2019", "'").replaceAll(/[\u201c\u201d]/g, '"').replace(/[^ -~]/g, "").slice(0, 200);
      if (plain) send({ type: "text", text: plain });
    }
  };
  useEffect(() => {
    const box = typing.current!;
    box.addEventListener("beforeinput", onTyped);
    return () => box.removeEventListener("beforeinput", onTyped);
  });

  return (
    <div className="machine stack" ref={whole}>
      <p id="keys-help">
        {live ? (focused ? `Your keyboard types on the old computer. Shift+Esc gives it back to this page.${filled && escapes ? " Esc alone leaves the full window." : ""}` : "Select the screen to type on it.") : "\u00a0"}
      </p>
      <Computer bare={filled || glass === null} glass={glass ?? undefined} power={POWER[state]} savedAt={savedAt} faces>
        <div
          ref={area} className="machine-screen" role="application" tabIndex={live && !left ? 0 : -1} aria-label={`${name}, running`} aria-describedby="keys-help"
          onKeyDown={(event) => onKey(event, true)} onKeyUp={(event) => onKey(event, false)} onFocus={() => (setFocused(true), setLeft(false))} onBlur={() => (setFocused(false), letGo())}
          onPointerDown={() => area.current?.focus()}
        >
          <Screen name={`What ${name} shows`} quiet tallest={window.innerHeight - (filled ? 0 : SPARE)} picture={state === "over" || state === "refused" ? null : picture} wait={
            state === "over" ? ENDINGS[ending ?? ""] ?? "The computer is off."
            : state === "refused" ? "No computer is free, or the connection failed."
            : "Switching the computer on..."
          } />
        </div>
      </Computer>
      <div className="row machine-status">
        <OriginalColours />
        {live && minutes !== null && <p>About {minutes === 1 ? "1 minute" : `${minutes} minutes`} left.</p>}
        {/* The line above changes all the time. Only the last minute is worth an interruption. */}
        <p role="status" className="hidden">{live && minutes === 1 ? "This computer switches off in about a minute." : ""}</p>
        <p role="status" className="saved">
          {state === "reconnecting" ? "The connection was lost. Trying again..." : live && savedAt && typedAt && savedAt > typedAt ? `Your work is saved. ${savedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}
        </p>
      </div>
      {(state === "over" || state === "refused") && (
        <div className="row">
          <button type="button" onClick={restart}>{state === "over" && ending !== "full" && ending !== "limit" ? "Switch it on again" : "Try again"}</button>
          {instead}
        </div>
      )}
      <div className="touch" hidden={!live}>
        <div className="touch-keys" role="group" aria-label="Keys that a phone doesn't have">
          {TOUCH_KEYS.map(([label, key]) => (
            <button type="button" className="quiet" key={key} aria-label={KEY_WORDS[label]} onPointerDown={(event) => event.preventDefault()} onClick={() => send({ type: "key", key })}>{label}</button>
          ))}
        </div>
        {/* The help above changes when the screen loses focus. That would move this button away from the finger. */}
        <button type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => typing.current?.focus()}>Show my keyboard</button>
        <textarea ref={typing} className="typing" aria-label={`Type on ${name}`} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} />
      </div>
      {/* A mouse leaves the keyboard on the old computer. */}
      <div className="row machine-tools" onMouseDown={(event) => event.preventDefault()}>
        {live && <button type="button" className="quiet" id="after-machine" onClick={() => area.current?.focus()}>Type on the old computer</button>}
        {document.fullscreenEnabled && <button type="button" className="quiet" disabled={!live} onClick={filled ? leave : fill}>{filled ? "Leave the full window" : "Fill the window"}</button>}
        <button type="button" className="quiet" disabled={!live || !picture} onClick={() => window.print()} aria-describedby="print-help">Print this screen</button>
        <p id="print-help">Prints what the screen shows now. It is not the old program's own printing.</p>
      </div>
      {live && picture && <Paper name={name} picture={picture} />}
    </div>
  );
}

/** The whole window for the old computer, where the browser can do that. */
function useFullWindow(whole: RefObject<HTMLDivElement | null>, onFilled: () => void) {
  const [filled, setFilled] = useState(false);
  // True when the browser keeps Esc for itself, so that the old program never gets it.
  const [escapes, setEscapes] = useState(true);
  const [, measure] = useState(0);
  useEffect(() => {
    const changed = () => setFilled(document.fullscreenElement !== null && document.fullscreenElement === whole.current);
    // A window can get taller without getting wider, and then the picture may be bigger too.
    const resized = () => measure(window.innerHeight);
    document.addEventListener("fullscreenchange", changed);
    window.addEventListener("resize", resized);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      window.removeEventListener("resize", resized);
    };
  }, []);
  const fill = async () => {
    try {
      await whole.current!.requestFullscreen();
    } catch {
      return; // The browser said no, and the page still works as it is.
    }
    onFilled();
    const { keyboard } = navigator as { keyboard?: { lock?(keys: string[]): Promise<void> } };
    setEscapes(!(await keyboard?.lock?.(["Escape"]).then(() => true, () => false)));
  };
  const leave = () => void (document.fullscreenElement && document.exitFullscreen().catch(() => {}));
  return { filled, escapes, fill, leave };
}

/** The screen as it goes to the printer. It is always there, so the browser's own print menu works too. */
function Paper({ name, picture }: { name: string; picture: Shown }) {
  const [day, setDay] = useState(() => new Date());
  useEffect(() => {
    const printing = () => flushSync(() => setDay(new Date()));
    window.addEventListener("beforeprint", printing);
    return () => window.removeEventListener("beforeprint", printing);
  }, []);
  return createPortal(
    <div className="paper">
      <p>{name}, {day.toLocaleDateString(undefined, { dateStyle: "long" })}</p>
      {picture.text ? <pre>{picture.text.replaceAll("\ufffd", " ")}</pre> : <img src={picture.src} alt="" />}
    </div>, document.body);
}
