import { hasDots, rightsFor } from '@/lib/access';
import { recordOpening } from '@/lib/activity';
import { isMissing, read, stat } from '@/lib/files';
import { notFound, serve } from '@/lib/serve';
import { accessOf, currentUser } from '@/lib/session';

function target(request: Request) {
  const values = new URL(request.url).searchParams;
  return { bucket: values.get('bucket') ?? '', path: values.get('path') ?? '' };
}

export async function GET(request: Request) {
  const user = await currentUser();
  const { bucket, path } = target(request);
  if (!user || !bucket || !path || path.endsWith('/') || hasDots(path)) return notFound();
  if (!rightsFor(await accessOf(user), bucket, path).download) return notFound();
  try {
    const found = await stat(bucket, path);
    if (!found) return notFound();
    await recordOpening(request, 'file', { user, target: `${bucket}/${path}` });
    return await serve(request, {
      ...found,
      name: path.slice(path.lastIndexOf('/') + 1),
      open: (start, length) => read(bucket, path, start, length),
    });
  } catch (error) {
    if (isMissing(error)) return notFound();
    throw error;
  }
}

export const HEAD = GET;
