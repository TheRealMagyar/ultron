// Limits attempts in memory: a single process serves the site.
const MAX_KEYS = 5000;

export class Limiter {
  private readonly tries = new Map<string, { count: number; until: number }>();
  private readonly max: number;
  private readonly windowMs: number;

  constructor(max: number, windowMs: number) {
    this.max = max;
    this.windowMs = windowMs;
  }

  /** Counts the attempt and tells whether it is still within the limit. */
  allow(key: string): boolean {
    const now = Date.now();
    const entry = this.tries.get(key);
    if (entry && entry.until > now) {
      entry.count += 1;
      return entry.count <= this.max;
    }
    if (this.tries.size >= MAX_KEYS) {
      for (const [name, { until }] of this.tries) if (until <= now) this.tries.delete(name);
      if (this.tries.size >= MAX_KEYS) return false;
    }
    this.tries.set(key, { count: 1, until: now + this.windowMs });
    return true;
  }

  clear(key: string) {
    this.tries.delete(key);
  }
}
