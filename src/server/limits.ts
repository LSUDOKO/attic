/** Counts what each visitor does in a sliding window. */
export class RateLimit {
  private readonly seen = new Map<string, number[]>();

  constructor(private readonly max: number, private readonly windowMs: number, private readonly now: () => number = Date.now) {}

  /** Returns true when this one is allowed, and counts it. */
  take(who: string): boolean {
    const since = this.now() - this.windowMs;
    const recent = (this.seen.get(who) ?? []).filter((at) => at > since);
    const allowed = recent.length < this.max;
    if (allowed) recent.push(this.now());
    this.seen.set(who, recent);
    // A flood of made-up visitors must not fill the memory.
    if (this.seen.size > 10_000) for (const [key, times] of this.seen) if ((times.at(-1) ?? 0) <= since) this.seen.delete(key);
    return allowed;
  }
}

/** A total for the whole site, which starts again every day. */
export class DailyCap {
  private day = "";
  private used = 0;

  constructor(private readonly max: number, private readonly now: () => number = Date.now) {}

  take(): boolean {
    const today = new Date(this.now()).toISOString().slice(0, 10);
    if (today !== this.day) [this.day, this.used] = [today, 0];
    if (this.used >= this.max) return false;
    this.used++;
    return true;
  }

  /** For one that came to nothing. */
  giveBack() {
    if (this.used > 0) this.used--;
  }
}
