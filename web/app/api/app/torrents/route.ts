import { torrentRights } from '@/lib/access';
import { forApp, refuse, reply } from '@/lib/app-api';
import { accessOf } from '@/lib/session';
import { listTorrents, torrentFiles, torrentsInstalled, TorrentsUnavailable } from '@/lib/torrents';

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
    if (error instanceof TorrentsUnavailable) return refuse(503, 'torrents');
    throw error;
  }
});
