import 'server-only';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { canSeeTorrents, torrentRights, type Access } from './access';
import { env } from './env';

const TIMEOUT = 10_000;
// The client sees this folder in its own container.
const CLIENT_FOLDER = '/downloads';

export type Torrent = {
  hash: string; name: string; size: number; progress: number; ratio: number; savePath: string;
  isStopped: boolean; downloadSpeed: number; uploadSpeed: number;
};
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

async function send(route: string, body?: BodyInit): Promise<Response> {
  const settings = env.torrent;
  if (!settings) throw new TorrentsUnavailable();
  const attempt = () => fetch(`${settings.url}/api/v2/${route}`, {
    method: body ? 'POST' : 'GET',
    body,
    headers: { Cookie: cookie, Referer: settings.url },
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT),
  });
  try {
    if (!cookie) await login(settings);
    let reply = await attempt();
    if (reply.status === 401 || reply.status === 403) {
      await login(settings);
      reply = await attempt();
    }
    // 409: it has this torrent already.
    if (!reply.ok && reply.status !== 409) throw new Error(`Torrent client: ${reply.status}`);
    return reply;
  } catch (error) {
    console.error('Torrents:', (error as Error).message);
    throw new TorrentsUnavailable();
  }
}

const ask = async <Result>(route: string) => await (await send(route)).json() as Result;

export const torrentsInstalled = () => env.torrent !== null;

type ClientTorrent = {
  hash: string; name: string; size: number; progress: number; ratio: number; save_path: string; state: string; dlspeed: number; upspeed: number;
};

export async function listTorrents(access: Access): Promise<Torrent[]> {
  if (!canSeeTorrents(access)) return [];
  const list = await ask<ClientTorrent[]>('torrents/info?sort=added_on&reverse=true');
  return list
    .filter((torrent) => torrentRights(access, torrent.hash).see)
    .map(({ hash, name, size, progress, ratio, save_path: savePath, state, dlspeed, upspeed }) => ({
      hash, name, size, progress, ratio, savePath,
      // Version 4 of the client says paused, version 5 says stopped.
      isStopped: /^(stopped|paused)/.test(state ?? ''),
      downloadSpeed: dlspeed ?? 0,
      uploadSpeed: upspeed ?? 0,
    }));
}

/** Only magnet links: from another address the client itself would download, also from inside the home network. */
export const isMagnet = (link: string) => link.length <= 10_000 && !/\s/.test(link)
  && /^magnet:\?(.*&)?xt=urn:(btih|btmh):[0-9a-z]+(&|$)/i.test(link);

// Every .torrent file is a bencode dictionary, so it starts with the letter "d".
const isTorrentFile = (data: Uint8Array) => data[0] === 0x64;

/** A magnet link or the content of a .torrent file. False if the client did not take it, mostly because it has it already. */
export async function addTorrent(source: string | Uint8Array<ArrayBuffer>): Promise<boolean> {
  if (typeof source === 'string' ? !isMagnet(source) : !isTorrentFile(source)) return false;
  const form = new FormData();
  if (typeof source === 'string') form.set('urls', source);
  else form.set('torrents', new Blob([source], { type: 'application/x-bittorrent' }), 'new.torrent');
  const reply = await send('torrents/add', form);
  return reply.ok && (await reply.text()).trim() !== 'Fails.';
}

export const TORRENT_CHANGES = ['start', 'stop', 'delete'] as const;

export async function changeTorrent(hash: string, change: typeof TORRENT_CHANGES[number]) {
  await send(`torrents/${change}`, new URLSearchParams({ hashes: hash, ...(change === 'delete' && { deleteFiles: 'true' }) }));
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
