import 'server-only';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { canSeeTorrents, torrentRights, type Access } from './access';
import { env } from './env';

const TIMEOUT = 10_000;
// The client sees this folder in its own container.
const CLIENT_FOLDER = '/downloads';

export type Torrent = { hash: string; name: string; size: number; progress: number; ratio: number; savePath: string };
export type TorrentFile = { index: number; name: string; size: number; ready: boolean };

export class TorrentsUnavailable extends Error {}

let cookie = '';

async function login(settings: NonNullable<typeof env.torrent>) {
  const reply = await fetch(`${settings.url}/api/v2/auth/login`, {
    method: 'POST',
    headers: { Referer: settings.url },
    body: new URLSearchParams({ username: settings.user, password: settings.password }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  cookie = reply.headers.getSetCookie()[0]?.split(';')[0] ?? '';
  if (!cookie) throw new Error('The torrent client refused the sign-in.');
}

async function ask<Result>(route: string): Promise<Result> {
  const settings = env.torrent;
  if (!settings) throw new TorrentsUnavailable();
  const send = () => fetch(`${settings.url}/api/v2/${route}`, {
    headers: { Cookie: cookie, Referer: settings.url },
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT),
  });
  try {
    if (!cookie) await login(settings);
    let reply = await send();
    if (reply.status === 401 || reply.status === 403) {
      await login(settings);
      reply = await send();
    }
    if (!reply.ok) throw new Error(`Torrent client: ${reply.status}`);
    return await reply.json() as Result;
  } catch (error) {
    console.error('Torrents:', (error as Error).message);
    throw new TorrentsUnavailable();
  }
}

export const torrentsInstalled = () => env.torrent !== null;

export async function listTorrents(access: Access): Promise<Torrent[]> {
  if (!canSeeTorrents(access)) return [];
  const list = await ask<(Omit<Torrent, 'savePath'> & { save_path: string })[]>('torrents/info?sort=added_on&reverse=true');
  return list
    .filter((torrent) => torrentRights(access, torrent.hash).see)
    .map(({ hash, name, size, progress, ratio, save_path: savePath }) => ({ hash, name, size, progress, ratio, savePath }));
}

export async function torrentFiles(hash: string): Promise<TorrentFile[]> {
  const list = await ask<{ index: number; name: string; size: number; progress: number; priority: number }[]>(
    `torrents/files?hash=${encodeURIComponent(hash)}`,
  );
  return list
    .filter((file) => file.priority > 0)
    .map(({ index, name, size, progress }) => ({ index, name, size, ready: progress === 1 }));
}

/** The place of a finished file on the disk, or null. It never leads out of the downloads folder. */
export async function torrentFilePath(torrent: Torrent, index: number) {
  const settings = env.torrent;
  const file = (await torrentFiles(torrent.hash)).find((item) => item.index === index);
  if (!settings || !file?.ready) return null;
  try {
    const root = await realpath(settings.folder);
    const full = await realpath(path.join(root, path.posix.relative(CLIENT_FOLDER, torrent.savePath), file.name));
    if (!full.startsWith(root + path.sep)) return null;
    const { size, mtime } = await stat(full);
    return { path: full, name: path.posix.basename(file.name), size, modified: mtime };
  } catch {
    return null;
  }
}
