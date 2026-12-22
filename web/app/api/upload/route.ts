import { isSafePath, rightsFor } from '@/lib/access';
import { record } from '@/lib/activity';
import { isMissing } from '@/lib/files';
import { PART_SIZE } from '@/lib/links';
import { notFound } from '@/lib/serve';
import { accessOf, currentUser, type User } from '@/lib/session';
import { begin, cancel, finish, Interrupted, NotEnoughSpace, placeOf, savePart, TooMany, UnknownUpload } from '@/lib/uploads';

// POST: start, PUT: one part, PATCH: finish, DELETE: cancel.

const refuse = (status: number, error: string) => Response.json({ error }, { status });

async function mayUpload(user: User, bucket: string, path: string) {
  // The right is needed on the folder, because a file with a taken name is saved there under another name.
  const folder = path.slice(0, path.lastIndexOf('/') + 1);
  return rightsFor(await accessOf(user), bucket, folder).upload;
}

async function answer(request: Request, work: (user: User, values: URLSearchParams) => Promise<Response>) {
  const user = await currentUser();
  if (!user) return notFound();
  try {
    return await work(user, new URL(request.url).searchParams);
  } catch (error) {
    if (error instanceof UnknownUpload || isMissing(error)) return notFound();
    if (error instanceof TooMany) return refuse(429, 'busy');
    if (error instanceof NotEnoughSpace) return refuse(507, 'space');
    if (error instanceof Interrupted || request.signal.aborted) return refuse(400, 'interrupted');
    console.error('Upload:', (error as Error).message);
    return refuse(500, 'server');
  }
}

/** The right can be taken away during an upload, so every step checks it. */
const withUpload = (request: Request, work: (user: User, id: string, values: URLSearchParams) => Promise<Response>) => (
  answer(request, async (user, values) => {
    const id = values.get('id') ?? '';
    const { bucket, path } = placeOf(user.id, id);
    if (!await mayUpload(user, bucket, path)) {
      await cancel(user.id, id);
      return notFound();
    }
    return work(user, id, values);
  })
);

export const POST = (request: Request) => answer(request, async (user, values) => {
  const bucket = values.get('bucket') ?? '';
  const path = (values.get('path') ?? '').normalize('NFC');
  const size = values.get('size') ?? '';
  if (!bucket || !await mayUpload(user, bucket, path)) return notFound();
  if (!isSafePath(path)) return refuse(400, 'name');
  // MinIO allows at most ten thousand parts, about 156 GB with 16 MB parts.
  if (!/^\d{1,12}$/.test(size) || Number(size) > 10_000 * PART_SIZE) return refuse(400, 'size');
  return Response.json(await begin(user.id, bucket, path, Number(size)), { status: 201 });
});

export const PUT = (request: Request) => withUpload(request, async (user, id, values) => {
  await savePart(user.id, id, Number(values.get('part')), request.body);
  return Response.json({});
});

export const PATCH = (request: Request) => withUpload(request, async (user, id) => {
  const { bucket } = placeOf(user.id, id);
  const path = await finish(user.id, id);
  await record('file.uploaded', { user, target: `${bucket}/${path}` });
  return Response.json({ path });
});

export const DELETE = (request: Request) => withUpload(request, async (user, id) => {
  await cancel(user.id, id);
  return Response.json({});
});
