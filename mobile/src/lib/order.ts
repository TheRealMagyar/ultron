import { readStored, store } from './storage';
import { createStore } from './store';

/** A choice about how folders are shown. It stays for every folder. */
function choice(name: string) {
  const chosen = createStore(readStored<boolean>(name) ?? false);
  return {
    use: chosen.use,
    set(next: boolean) {
      store(name, next);
      chosen.set(next);
    },
  };
}

export const newestFirst = choice('newest-first');
export const asPictures = choice('as-pictures');
