import { hasDots, isSafePath, rightsFor } from '@/lib/access';
import { Interrupted, isMissing, NotEnoughSpace, read, stat, TooMany, upload } from '@/lib/files';
import { notFound, serve } from '@/lib/serve';
import { accessOf, currentUser } from '@/lib/session';

function target(request: Request) {
  const values = new URL(request.url).searchParams;
  return { bucket: values.get('tarolo') ?? '', path: values.get('ut') ?? '' };
}

export async function GET(request: Request) {
  const user = await currentUser();
  const { bucket, path } = target(request);
  if (!user || !bucket || !path || path.endsWith('/') || hasDots(path)) return notFound();
  if (!rightsFor(await accessOf(user), bucket, path).download) return notFound();
  try {
    const found = await stat(bucket, path);
    if (!found) return notFound();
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

const refuse = (status: number, error: string) => Response.json({ error }, { status });

export async function PUT(request: Request) {
  const user = await currentUser();
  const { bucket, path: received } = target(request);
  const path = received.normalize('NFC');
  if (!user || !bucket) return notFound();
  // A mappára kell a jog, mert azonos névnél a fájl ugyanott, de más néven jön létre.
  const folder = path.slice(0, path.lastIndexOf('/') + 1);
  if (!rightsFor(await accessOf(user), bucket, folder).upload) return notFound();
  if (!isSafePath(path)) return refuse(400, 'name');

  const length = request.headers.get('content-length') ?? '';
  if (!/^\d{1,15}$/.test(length)) return refuse(411, 'length');
  try {
    return Response.json({ path: await upload(user.id, bucket, path, Number(length), request.body) }, { status: 201 });
  } catch (error) {
    if (error instanceof TooMany) return refuse(429, 'busy');
    if (error instanceof NotEnoughSpace) return refuse(507, 'space');
    if (error instanceof Interrupted || request.signal.aborted) return refuse(400, 'interrupted');
    if (isMissing(error)) return notFound();
    console.error('Feltöltés:', (error as Error).message);
    return refuse(500, 'server');
  }
}
