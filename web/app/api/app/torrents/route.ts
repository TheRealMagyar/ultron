import { torrentRights } from '@/lib/access';
import { record } from '@/lib/activity';
import { forAdmin, forApp, readBody, refuse, reply } from '@/lib/app-api';
import { accessOf } from '@/lib/session';
import {
  addTorrent, changeTorrent, listTorrents, TORRENT_CHANGES, torrentFiles, torrentsInstalled, TorrentsUnavailable,
} from '@/lib/torrents';

const MAX_FILE = 10 * 1024 ** 2;

function unavailable(error: unknown) {
  if (error instanceof TorrentsUnavailable) return refuse(503, 'torrents');
  throw error;
}

/** Without a hash the torrents, otherwise the files of one. */
export const GET = (request: Request) => forApp(async (user) => {
  const access = await accessOf(user);
  const hash = new URL(request.url).searchParams.get('hash');
  if (!torrentsInstalled()) return hash ? refuse(404, 'missing') : reply({ torrents: [] });
  try {
    const torrents = await listTorrents(access);
    if (!hash) return reply({ torrents: torrents.map(({ savePath: _, ...torrent }) => torrent) });
    if (!torrents.some((torrent) => torrent.hash === hash)) return refuse(404, 'missing');
    const { download } = torrentRights(access, hash);
    return reply({
      files: (await torrentFiles(hash)).map(({ index, name, size, ready }) => (
        { index, name, size, ready, download: ready && download }
      )),
    });
  } catch (error) {
    return unavailable(error);
  }
});

/** A new torrent, only for admins: a .torrent file as it is, or { magnet }. */
export const PUT = (request: Request) => forAdmin(async (user) => {
  const isFile = request.headers.get('content-type') === 'application/x-bittorrent';
  if (isFile && !(Number(request.headers.get('content-length') ?? Infinity) <= MAX_FILE)) return refuse(400, 'torrent');
  const source = isFile ? new Uint8Array(await request.arrayBuffer()) : String((await readBody(request, 20_000)).magnet ?? '').trim();
  try {
    if (!await addTorrent(source)) return refuse(400, 'torrent');
  } catch (error) {
    return unavailable(error);
  }
  const name = typeof source === 'string' ? new URL(source).searchParams.get('dn') : null;
  await record('torrent.added', { user, target: name ?? undefined });
  return reply({});
});

const NAMES = { start: 'torrent.started', stop: 'torrent.stopped', delete: 'torrent.deleted' } as const;

/** { hash, change }: start, stop, or delete together with its files. */
export const POST = (request: Request) => forAdmin(async (user) => {
  const { hash, change } = await readBody(request);
  const wanted = TORRENT_CHANGES.find((item) => item === change);
  try {
    const torrent = (await listTorrents(await accessOf(user))).find((item) => item.hash === hash);
    if (!wanted || !torrent) return refuse(404, 'missing');
    await changeTorrent(torrent.hash, wanted);
    await record(NAMES[wanted], { user, target: torrent.name });
  } catch (error) {
    return unavailable(error);
  }
  return reply({});
});
