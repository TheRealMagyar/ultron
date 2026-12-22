import 'server-only';
import { Readable } from 'node:stream';
import mime from 'mime-types';
import { parseRange } from './access';
import { isPdf, viewableType } from './media';

type Source = {
  name: string;
  size: number;
  etag: string;
  modified: Date;
  open: (start: number, length: number) => Promise<Readable> | Readable;
};

/** Missing and forbidden items get this same reply, so it does not reveal what exists. */
export const notFound = () => new Response('File not found.', {
  status: 404,
  headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
});

function disposition(kind: 'inline' | 'attachment', name: string) {
  const plain = name.replace(/[^\x20-\x7e]|["\\%]/g, '_');
  const encoded = encodeURIComponent(name.toWellFormed())
    .replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${kind}; filename="${plain}"; filename*=UTF-8''${encoded}`;
}

export async function serve(request: Request, { name, size, etag, modified, open }: Source): Promise<Response> {
  const inline = new URL(request.url).searchParams.has('view');
  // The browser's own PDF viewer runs apart from the site, and does not start in a sandbox.
  const isDocument = inline && isPdf(name);
  const viewType = isDocument ? 'application/pdf' : inline ? viewableType(name) : null;
  const tag = `"${etag.replace(/[^\w-]/g, '')}"`;
  const headers = new Headers({
    'Content-Type': viewType ?? (mime.lookup(name) || 'application/octet-stream'),
    'Content-Disposition': disposition(viewType ? 'inline' : 'attachment', name),
    // An uploaded file may come from a stranger, so code in it must never run in the name of the site.
    'Content-Security-Policy': isDocument ? "default-src 'none'; style-src 'unsafe-inline'" : "sandbox; default-src 'none'",
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-cache, no-transform',
    'Accept-Ranges': 'bytes',
    'Last-Modified': modified.toUTCString(),
    ETag: tag,
  });

  // If the file has changed, resuming would give a broken file, so it is sent from the start.
  const resumable = [null, tag].includes(request.headers.get('if-range'));
  const range = resumable ? parseRange(request.headers.get('range'), size) : null;
  if (range === 'invalid') {
    headers.set('Content-Range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  const start = range?.start ?? 0;
  const length = range ? range.end - range.start + 1 : size;
  headers.set('Content-Length', String(length));
  if (range) headers.set('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
  const status = range ? 206 : 200;
  if (request.method === 'HEAD' || length === 0) return new Response(null, { status, headers });

  const stream = await open(start, length);
  const stop = () => stream.destroy();
  stream.on('error', () => {});
  stream.once('close', () => request.signal.removeEventListener('abort', stop));
  request.signal.addEventListener('abort', stop);
  if (request.signal.aborted) stop();
  return new Response(Readable.toWeb(stream) as unknown as ReadableStream, { status, headers });
}
