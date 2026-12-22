import type { Readable } from 'node:stream';
import { recordOpening } from '@/lib/activity';
import { isMissing, read } from '@/lib/files';
import { openLink } from '@/lib/public-links';
import { notFound, serve } from '@/lib/serve';

// Anyone with a link can download, so strangers must not use up every connection of the site.
const MAX_STREAMS = 48;
let streams = 0;

function counted(stream: Readable) {
  streams += 1;
  stream.once('close', () => { streams -= 1; });
  return stream;
}

type Props = { params: Promise<{ token: string }> };

/** The name in the address is only there for the visitor's sake, the token decides which file it is. */
export async function GET(request: Request, { params }: Props) {
  const file = await openLink((await params).token);
  if (!file) return notFound();
  if (streams >= MAX_STREAMS) return new Response('Too many downloads right now.', { status: 503, headers: { 'Retry-After': '30' } });
  await recordOpening(request, 'link', { target: `${file.bucket}/${file.path}` });
  try {
    return await serve(request, {
      ...file,
      open: async (start, length) => counted(await read(file.bucket, file.path, start, length)),
    });
  } catch (error) {
    if (isMissing(error)) return notFound();
    throw error;
  }
}

export const HEAD = GET;
