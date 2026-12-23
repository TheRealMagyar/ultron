// The browser is only used to try the screens during development.
export const readStored = <Value>(key: string) => JSON.parse(localStorage.getItem(key) ?? 'null') as Value | null;
export const store = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));
