import { fetch } from 'expo/fetch';
import { Platform } from 'react-native';
import { getSession, setSession, type User } from './session';
import { getLanguage, type Text } from './i18n';

// The website answers under /api/app. The files come from the same addresses as in the browser.
const VERSION = 1;
const TIMEOUT = 20_000;
export const USER_AGENT = `UltronApp/1.0 (${Platform.OS === 'ios' ? 'iPhone' : 'Android'})`;

export type FileEntry = {
  type: 'file'; name: string; path: string; size: number; modified: string | null; download: boolean; delete: boolean;
};
export type FolderEntry = { type: 'folder'; name: string; path: string };
export type Entry = FileEntry | FolderEntry;
export type FolderPage = { upload: boolean; total: number; entries: Entry[] };
export type Torrent = {
  hash: string; name: string; size: number; progress: number; ratio: number;
  // Missing from the answer of an older website.
  isStopped?: boolean; downloadSpeed?: number; uploadSpeed?: number;
};
export type TorrentFile = { index: number; name: string; size: number; ready: boolean; download: boolean };
export type LinkState = { url: string | null; exists: boolean; expiresAt: string | null; isPublic: boolean };

const MESSAGES: Record<string, Text> = {
  network: 'The server cannot be reached. Check your connection.',
  'not-ultron': 'There is no Ultron at this address, or its website has to be updated first.',
  'old-app': 'The server is newer than this app. Update the app.',
  wrong: 'Wrong username or password.',
  'wrong-code': 'This code is wrong or has expired. Wait for the next one and try again.',
  expired: 'The sign-in took too long. Start again.',
  'too-many': 'Too many attempts. Wait a few minutes and try again.',
  busy: 'The server is busy. Try again a little later.',
  'signed-out': 'You have been signed out. Sign in again.',
  missing: 'This no longer exists, or it is no longer shared with you.',
  'old-server': 'The website on the server has to be updated first.',
  'bucket-name': 'A name can have 3–63 lowercase letters, numbers and dashes.',
  'bucket-exists': 'There is a bucket with this name already.',
  'bucket-not-empty': 'Only an empty bucket can be deleted.',
  'two-factor': 'This opens only if two-factor sign-in is on for your account. You can turn it on at My account on the website.',
  torrent: 'This torrent could not be added. It may be on the server already.',
  torrents: 'The torrent client is not available right now. Try again later.',
};

export class ApiError extends Error {
  readonly code: string;
  /** Set when the website already gave the text for the person, in the language of the app. */
  readonly text?: string;

  constructor(code: string, text?: string) {
    super(code);
    this.text = text;
    this.code = code;
  }
}

export function messageOf(error: unknown): Text {
  if (error instanceof ApiError && error.text) return error.text as Text;
  return MESSAGES[error instanceof ApiError ? error.code : ''] ?? 'Something went wrong. Try again.';
}

type Values = Record<string, string | number | undefined>;

const queryOf = (values: Values) => Object.entries(values)
  .filter(([, value]) => value !== undefined && value !== '')
  .map(([name, value]) => `${name}=${encodeURIComponent(String(value))}`)
  .join('&');

async function send<Data>(server: string, token: string | null, method: string, path: string, body?: unknown): Promise<Data> {
  const isFile = body instanceof Uint8Array;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT);
  let status: number;
  let data: ({ error?: string; message?: string } & Data) | null;
  try {
    const answer = await fetch(`${server}${path}`, {
      method,
      // The token is in a header, so cookies are never needed.
      credentials: 'omit',
      signal: stop.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
        'X-Ultron-Language': getLanguage(),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body !== undefined && { 'Content-Type': isFile ? 'application/x-bittorrent' : 'application/json' }),
      },
      body: body === undefined ? undefined : isFile ? body as Uint8Array<ArrayBuffer> : JSON.stringify(body),
    });
    status = answer.status;
    data = await answer.json().catch(() => null);
  } catch {
    throw new ApiError('network');
  } finally {
    clearTimeout(timer);
  }
  if (status >= 200 && status < 300 && data) return data;
  // The website itself always says what is missing, so it does not know this address yet.
  if (status === 404 && !data) throw new ApiError('old-server');
  if (status === 422 && data?.message) throw new ApiError('explained', data.message);
  throw new ApiError(data?.error ?? (status >= 500 ? 'network' : 'unknown'));
}

export async function call<Data>(method: string, path: string, values: Values = {}, body?: unknown): Promise<Data> {
  const session = getSession();
  if (!session) throw new ApiError('signed-out');
  const query = queryOf(values);
  try {
    return await send<Data>(session.server, session.token, method, query ? `${path}?${query}` : path, body);
  } catch (error) {
    // The password was changed, or the admin disabled the account. A newer sign-in must stay.
    if (error instanceof ApiError && error.code === 'signed-out' && getSession()?.token === session.token) setSession(null);
    throw error;
  }
}

type SignedIn = { token: string; user: User };

export async function checkServer(server: string) {
  const found = await send<{ name?: string; version?: number }>(server, null, 'GET', '/api/app').catch((error) => {
    throw error instanceof ApiError && error.code === 'network' ? error : new ApiError('not-ultron');
  });
  if (found.name !== 'ultron') throw new ApiError('not-ultron');
  if ((found.version ?? 0) > VERSION) throw new ApiError('old-app');
}

export const signIn = (server: string, username: string, password: string) => (
  send<SignedIn | { login: string }>(server, null, 'POST', '/api/app/session', { username, password })
);
export const sendCode = (server: string, login: string, code: string) => (
  send<SignedIn>(server, null, 'PUT', '/api/app/session', { login, code })
);

export async function signOut() {
  // Without a connection the phone still forgets the token. On the server it expires by itself.
  await call('DELETE', '/api/app/session').catch(() => {});
  setSession(null);
}

/** The admin may have changed the rank since the last start. */
export async function refreshUser() {
  const { user } = await call<{ user: User }>('GET', '/api/app/session');
  const session = getSession();
  if (session && JSON.stringify(session.user) !== JSON.stringify(user)) setSession({ ...session, user });
}

export const listBuckets = () => call<{ buckets: string[] }>('GET', '/api/app/files');
export type Arrangement = { search: string; newest: boolean };
export const listFolder = (bucket: string, folder: string, { search, newest }: Arrangement, from = 0) => (
  call<FolderPage>('GET', '/api/app/files', { bucket, folder, from, q: search, sort: newest ? 'new' : undefined })
);
export const deleteFile = (bucket: string, path: string) => call('DELETE', '/api/app/files', { bucket, path });
export const listTorrents = () => call<{ torrents: Torrent[] }>('GET', '/api/app/torrents');
export const torrentFiles = (hash: string) => call<{ files: TorrentFile[] }>('GET', '/api/app/torrents', { hash });
export const readLink = (bucket: string, path: string) => call<LinkState>('GET', '/api/app/link', { bucket, path });
export const makeLink = (bucket: string, path: string, lifetime: number | null) => (
  call<LinkState>('POST', '/api/app/link', { bucket, path }, { lifetime })
);
export const stopLink = (bucket: string, path: string) => call<LinkState>('DELETE', '/api/app/link', { bucket, path });

export const createBucket = (bucket: string) => call('POST', '/api/app/files', { bucket });
export const deleteBucket = (bucket: string) => call('DELETE', '/api/app/files', { bucket });
export const addTorrent = (source: string | Uint8Array<ArrayBuffer>) => (
  call('PUT', '/api/app/torrents', {}, typeof source === 'string' ? { magnet: source } : source)
);
export const changeTorrent = (hash: string, change: 'start' | 'stop' | 'delete') => call('POST', '/api/app/torrents', {}, { hash, change });

/** Where a file is on the server: its path on the website, without the address. */
export const filePath = (bucket: string, path: string) => `/api/file?${queryOf({ bucket, path })}`;
/** A small square version of a picture. A changed picture has another address, so the phone keeps the old one no longer than needed. */
export const thumbPath = (bucket: string, { path, modified }: FileEntry) => `/api/app/thumb?${queryOf({ bucket, path, v: modified ?? undefined })}`;
export const torrentPath = (hash: string, file: number) => `/api/torrent?${queryOf({ hash, file })}`;

/** An address with the headers that pictures, films and downloads need. */
export function sourceOf(path: string, view = false) {
  const session = getSession();
  return {
    uri: `${session?.server ?? ''}${path}${view ? '&view=1' : ''}`,
    headers: { Authorization: `Bearer ${session?.token ?? ''}`, 'User-Agent': USER_AGENT },
  };
}

export const startUpload = (bucket: string, path: string, size: number) => (
  call<{ id: string; path: string }>('POST', '/api/upload', { bucket, path, size })
);
export const uploadPart = (id: string, part: number) => sourceOf(`/api/upload?${queryOf({ id, part })}`);
export const finishUpload = (id: string) => call<{ path: string }>('PATCH', '/api/upload', { id });
export const cancelUpload = (id: string) => call('DELETE', '/api/upload', { id });
