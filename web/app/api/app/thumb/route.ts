import { hasDots, rightsFor } from '@/lib/access';
import { forApp, refuse } from '@/lib/app-api';
import { accessOf } from '@/lib/session';
import { thumbnailOf } from '@/lib/thumbnail';

/** A small square version of a picture. The app adds the time of the last change to the address, so a phone may keep it. */
export const GET = (request: Request) => forApp(async (user) => {
  const values = new URL(request.url).searchParams;
  const bucket = values.get('bucket') ?? '';
  const path = values.get('path') ?? '';
  if (!bucket || !path || path.endsWith('/') || hasDots(path)) return refuse(404, 'missing');
  if (!rightsFor(await accessOf(user), bucket, path).download) return refuse(404, 'missing');
  const picture = await thumbnailOf(bucket, path, request.signal);
  if (!picture) return refuse(404, 'missing');
  return new Response(new Uint8Array(picture), {
    headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=31536000, immutable' },
  });
});
