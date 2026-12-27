/** What an error report may hold: which kind of error, and where in our own code. Everything else is dropped, whatever it is. */
type Frame = { filename?: string; function?: string; lineno?: number; colno?: number };
type Report = {
  type?: undefined; event_id?: string; timestamp?: number; platform?: string; level?: string; environment?: string; release?: string;
  exception?: { values?: { type?: string; stacktrace?: { frames?: Frame[] } }[] };
};

/** A name from our code. Anything with a space, a slash or an @ could be somebody's words. */
const name = (value: unknown) => (typeof value === "string" && /^[\w.$<>-]{1,80}$/.test(value) ? value : undefined);
const fileName = (value: unknown) => (typeof value === "string" ? name(value.split(/[?#]/)[0]!.split(/[/\\]/).at(-1)) : undefined);

/** Builds a new report from the few safe parts, so a field that a later Sentry version adds can't slip through. */
export function onlyWhereItBroke<T extends object>(event: T): T {
  const { event_id, timestamp, platform, level, environment, release, exception } = event as Report;
  const values = exception?.values?.map(({ type, stacktrace }) => ({
    type: name(type) ?? "Error",
    value: "",
    stacktrace: { frames: (stacktrace?.frames ?? []).map((frame) => ({ filename: fileName(frame.filename), function: name(frame.function), lineno: frame.lineno, colno: frame.colno })) },
  }));
  return { event_id, timestamp, platform, level, environment: name(environment), release: name(release), ...(values && { exception: { values } }) } as unknown as T;
}
