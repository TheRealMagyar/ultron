import { createReadStream } from 'node:fs';
import { torrentRights } from '@/lib/access';
import { recordOpening } from '@/lib/activity';
import { notFound, serve } from '@/lib/serve';
import { accessOf, currentUser } from '@/lib/session';
import { listTorrents, torrentFilePath, TorrentsUnavailable } from '@/lib/torrents';

export async function GET(request: Request) {
  const values = new URL(request.url).searchParams;
  const hash = values.get('hash') ?? '';
  const index = values.get('file') ?? '';
  const user = await currentUser();
  if (!user || !/^\d{1,9}$/.test(index)) return notFound();
  const access = await accessOf(user);
  if (!torrentRights(access, hash).download) return notFound();
  try {
    const torrent = (await listTorrents(access)).find((item) => item.hash === hash);
    const file = torrent && await torrentFilePath(torrent, Number(index));
    if (!file) return notFound();
    await recordOpening(request, 'torrent', { user, target: file.name });
    return await serve(request, {
      ...file,
      etag: `${file.size}-${file.modified.getTime()}`,
      open: (start, length) => createReadStream(file.path, { start, end: start + length - 1 }),
    });
  } catch (error) {
    if (error instanceof TorrentsUnavailable) return new Response(null, { status: 503 });
    throw error;
  }
}

export const HEAD = GET;
