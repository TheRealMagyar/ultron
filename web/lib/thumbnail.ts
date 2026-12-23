import 'server-only';
import sharp from 'sharp';
import { read, stat } from './files';

// The phone app shows small pictures in its lists. The phone keeps them, so each one is made once for a phone.
const SIDE = 400;
const MAX_BYTES = 40 * 1024 ** 2;
const MAX_PIXELS = 60_000_000;
const MAX_WAITING = 120;
// Formats that sharp reads without a platform-specific part. An iPhone's HEIC is not one of them.
const READABLE = /\.(jpe?g|png|webp|gif|avif)$/i;

// The Pi has other work too: one picture at a time, on one core, and nothing is kept in memory.
sharp.concurrency(1);
sharp.cache(false);
let last: Promise<unknown> = Promise.resolve();
let waiting = 0;

function inTurn<Result>(work: () => Promise<Result>): Promise<Result> {
  waiting += 1;
  const done = last.then(work);
  last = done.catch(() => {}).then(() => { waiting -= 1; });
  return done;
}

async function make(bucket: string, path: string, size: number): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  for await (const chunk of await read(bucket, path, 0, size)) chunks.push(chunk as Buffer);
  try {
    return await sharp(Buffer.concat(chunks), { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize(SIDE, SIDE, { fit: 'cover' })
      .webp({ quality: 72 })
      .toBuffer();
  } catch {
    // Not really a picture, or a damaged one.
    return null;
  }
}

/** A small square version of a picture, or null when there is none. "signal" tells that nobody waits for it any more. */
export async function thumbnailOf(bucket: string, path: string, signal: AbortSignal): Promise<Buffer | null> {
  if (!READABLE.test(path) || waiting >= MAX_WAITING) return null;
  const found = await stat(bucket, path);
  if (!found || found.size === 0 || found.size > MAX_BYTES) return null;
  return inTurn(async () => (signal.aborted ? null : make(bucket, path, found.size)));
}
