import { readStored, store } from './storage';
import { createStore } from './store';

export type User = { username: string; rank: string; admin: boolean; torrents: boolean };
export type Session = { server: string; token: string; user: User };

const session = createStore<Session | null>(readStored<Session>('session'));

export const useSession = session.use;
export const getSession = session.get;

export function setSession(next: Session | null) {
  store('session', next);
  session.set(next);
}

/** The server, so that only the name and the password have to be typed after signing out. */
export const lastServer = () => readStored<string>('server') ?? '';
export const rememberServer = (server: string) => store('server', server);
