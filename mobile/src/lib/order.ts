import { readStored, store } from './storage';
import { createStore } from './store';

/** Whether folders show the newest file first. It stays set for every folder. */
const newestFirst = createStore(readStored<boolean>('newest-first') ?? false);

export const useNewestFirst = newestFirst.use;

export function setNewestFirst(next: boolean) {
  store('newest-first', next);
  newestFirst.set(next);
}
