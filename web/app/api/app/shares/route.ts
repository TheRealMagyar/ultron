import { loadShares, saveShares } from '@/app/(app)/admin/actions';
import type { ShareRow, ShareTarget } from '@/lib/admin';
import { forAdmin, readBody, reply } from '@/lib/app-api';

// Who sees a bucket, folder, file or torrent, and what they may do with it. The actions check what they are given.

export const GET = (request: Request) => forAdmin(async () => {
  const values = Object.fromEntries(new URL(request.url).searchParams);
  return reply(await loadShares(values as unknown as ShareTarget));
});

export const POST = (request: Request) => forAdmin(async () => {
  const { target, rows } = await readBody(request, 200_000);
  return reply(await saveShares(target as ShareTarget, rows as ShareRow[]));
});
