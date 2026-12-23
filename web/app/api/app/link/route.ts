import { isBucketName, isObjectPath } from '@/lib/access';
import { record } from '@/lib/activity';
import { forApp, readBody, refuse, reply } from '@/lib/app-api';
import { isLifetime } from '@/lib/expiry';
import { createLink, findLink, removeLink, setLifetime, type FoundLink } from '@/lib/public-links';
import type { User } from '@/lib/session';
import { siteUrl } from '@/lib/settings';

// The public link of a file, only for admins. GET: the link, POST: a new link or a new time, DELETE: stop it.

const stateOf = async (link: FoundLink | null) => reply({
  url: link?.url || null,
  exists: link !== null,
  expiresAt: link?.expiresAt?.toISOString() ?? null,
  isPublic: (await siteUrl()).startsWith('https://'),
});

const forFile = (request: Request, work: (user: User, bucket: string, path: string) => Promise<Response>) => forApp((user) => {
  const values = new URL(request.url).searchParams;
  const bucket = values.get('bucket');
  const path = values.get('path');
  if (!user.rank.admin || !isBucketName(bucket) || !isObjectPath(path) || !path || path.endsWith('/')) {
    return Promise.resolve(refuse(404, 'missing'));
  }
  return work(user, bucket, path);
});

export const GET = (request: Request) => forFile(request, async (_user, bucket, path) => stateOf(await findLink(bucket, path)));

export const POST = (request: Request) => forFile(request, async (user, bucket, path) => {
  const { lifetime } = await readBody(request);
  if (!isLifetime(lifetime)) return refuse(400, 'lifetime');
  const target = `${bucket}/${path}`;
  // A link whose address is known keeps it and only gets a new time.
  if ((await findLink(bucket, path))?.url && await setLifetime(bucket, path, lifetime)) {
    await record('link.changed', { user, target });
    return stateOf(await findLink(bucket, path));
  }
  const link = await createLink(bucket, path, lifetime, null);
  if (!link) return refuse(404, 'missing');
  await record('link.created', { user, target });
  return stateOf(link);
});

export const DELETE = (request: Request) => forFile(request, async (user, bucket, path) => {
  await removeLink(bucket, path);
  await record('link.removed', { user, target: `${bucket}/${path}` });
  return stateOf(null);
});
