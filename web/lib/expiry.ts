// How long a public link works, in minutes. null means until it is turned off.
export type Lifetime = number | null;

export const HOUR = 60;
export const DAY = 24 * HOUR;
export const MAX_LIFETIME = 365 * DAY;

export const isLifetime = (value: unknown): value is Lifetime => (
  value === null || (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_LIFETIME)
);
