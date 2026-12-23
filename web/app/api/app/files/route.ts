import { canSee, hasDots, isBucketName, rightsFor } from '@/lib/access';
import { record } from '@/lib/activity';
import { forAdmin, forApp, refuse, reply } from '@/lib/app-api';
import { arrange } from '@/lib/arrange';
import { deleteFileOf } from '@/lib/delete-file';
import { createBucket, isMissing, listBuckets, listFolder, removeBucket } from '@/lib/files';
import { accessOf } from '@/lib/session';

// A phone gets a long folder in pieces, as the person scrolls.
const PAGE_SIZE = 200;

const values = (request: Request) => new URL(request.url).searchParams;

/** Without a bucket the buckets, otherwise the content of a folder from the "from"th item. "q" searches in the names, "sort=new" puts the newest first. */
export const GET = (request: Request) => forApp(async (user) => {
  const access = await accessOf(user);
  const bucket = values(request).get('bucket') ?? '';
  const folder = values(request).get('folder') ?? '';
  if (!bucket) return reply({ buckets: await listBuckets(access) });
  if ((folder && !folder.endsWith('/')) || hasDots(folder) || !canSee(access, bucket, folder)) return refuse(404, 'missing');
  try {
    const entries = arrange(await listFolder(access, bucket, folder), values(request).get('q') ?? '', values(request).get('sort') === 'new');
    const from = Math.max(0, Math.trunc(Number(values(request).get('from'))) || 0);
    return reply({
      upload: rightsFor(access, bucket, folder).upload,
      total: entries.length,
      entries: entries.slice(from, from + PAGE_SIZE).map(({ type, name, path, size, modified, rights }) => (
        type === 'folder'
          ? { type, name, path }
          : { type, name, path, size, modified, download: rights.download, delete: rights.delete }
      )),
    });
  } catch (error) {
    if (isMissing(error)) return refuse(404, 'missing');
    throw error;
  }
});

/** A new bucket, only for admins. */
export const POST = (request: Request) => forAdmin(async (user) => {
  const bucket = values(request).get('bucket');
  if (!isBucketName(bucket)) return refuse(400, 'bucket-name');
  if (!await createBucket(bucket)) return refuse(409, 'bucket-exists');
  await record('bucket.created', { user, target: bucket });
  return reply({});
});

/** A file, or without a path an empty bucket. */
export const DELETE = (request: Request) => forApp(async (user) => {
  const bucket = values(request).get('bucket');
  if (!values(request).has('path')) {
    if (!user.rank.admin || !isBucketName(bucket)) return refuse(404, 'missing');
    if (!await removeBucket(bucket)) return refuse(409, 'bucket-not-empty');
    await record('bucket.deleted', { user, target: bucket });
    return reply({});
  }
  const done = await deleteFileOf(user, values(request).get('bucket') ?? '', values(request).get('path') ?? '');
  return done ? reply({}) : refuse(404, 'missing');
});
