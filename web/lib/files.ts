import 'server-only';
import { statfs } from 'node:fs/promises';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import mime from 'mime-types';
import { Client } from 'minio';
import { canSee, numberedPath, rightsFor, type Access, type Rights } from './access';
import { env } from './env';

const PART_SIZE = 16 * 1024 * 1024;
// Ennyi helynek mindig maradnia kell, hogy az adatbázis és a rendszer ne álljon le.
const KEEP_FREE = 5 * 1024 ** 3;

const store = globalThis as { homeServerFiles?: Client };
// A most feltöltődő fájlok, hogy két egyszerre érkező, azonos nevű ne írja felül egymást.
const uploading = new Set<string>();

function client(): Client {
  store.homeServerFiles ??= new Client({ ...env.minio, useSSL: false, partSize: PART_SIZE });
  return store.homeServerFiles;
}

export type Entry = {
  type: 'folder' | 'file';
  name: string;
  path: string;
  size: number;
  modified: string | null;
  rights: Rights;
};

export class NotEnoughSpace extends Error {}
export class Interrupted extends Error {}
export class TooMany extends Error {}

// Minden futó feltöltés memóriát foglal, ezért kevés mehet egyszerre.
const MAX_UPLOADS = 6;
const MAX_UPLOADS_PER_USER = 2;
const running = new Set<{ userId: number; left: number }>();

/** A futó feltöltések hátralévő részét is levonja, különben együtt túltölthetnék a lemezt. */
async function hasSpace(): Promise<boolean> {
  const { bavail, bsize } = await statfs('/');
  const expected = [...running].reduce((sum, { left }) => sum + left, 0);
  return bavail * bsize - expected >= KEEP_FREE;
}

export async function listBuckets(access: Access): Promise<string[]> {
  const buckets = await client().listBuckets();
  return buckets.map((bucket) => bucket.name).filter((name) => canSee(access, name, ''));
}

export async function listFolder(access: Access, bucket: string, folder: string): Promise<Entry[]> {
  const entries: Entry[] = [];
  for await (const item of client().listObjectsV2(bucket, folder, false)) {
    const path: string = item.prefix ?? item.name;
    // Az üres mappákat egy azonos nevű, üres objektum jelöli.
    if (path === folder || !canSee(access, bucket, path)) continue;
    entries.push({
      type: item.prefix ? 'folder' : 'file',
      name: path.slice(folder.length).replace(/\/$/, ''),
      path,
      size: item.size ?? 0,
      modified: item.lastModified ? new Date(item.lastModified).toISOString() : null,
      rights: rightsFor(access, bucket, path),
    });
  }
  return entries.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name, 'hu') : a.type === 'folder' ? -1 : 1));
}

export function isMissing(error: unknown): boolean {
  return ['NotFound', 'NoSuchKey', 'NoSuchBucket', 'InvalidBucketNameError'].includes(
    (error as { code?: string; name?: string } | null)?.code ?? (error as Error | null)?.name ?? '',
  );
}

export async function stat(bucket: string, path: string) {
  try {
    const found = await client().statObject(bucket, path);
    return { size: found.size, etag: found.etag, modified: found.lastModified };
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

export function read(bucket: string, path: string, start: number, length: number): Promise<Readable> {
  return client().getPartialObject(bucket, path, start, length);
}

/** Feltölti a fájlt. Meglévőt sosem ír felül: ilyenkor sorszámozott nevet kap. */
export async function upload(userId: number, bucket: string, path: string, size: number, body: ReadableStream | null) {
  const own = [...running].filter((item) => item.userId === userId).length;
  if (running.size >= MAX_UPLOADS || own >= MAX_UPLOADS_PER_USER) throw new TooMany();
  const progress = { userId, left: size };
  running.add(progress);
  try {
    if (!await hasSpace()) throw new NotEnoughSpace();
    return await saveObject(bucket, path, size, body, (count) => { progress.left -= count; });
  } finally {
    running.delete(progress);
  }
}

async function saveObject(
  bucket: string, path: string, size: number, body: ReadableStream | null, onBytes: (count: number) => void,
): Promise<string> {
  let target = path;
  for (let count = 2; await stat(bucket, target) || uploading.has(`${bucket}/${target}`); count += 1) {
    target = numberedPath(path, count);
  }
  const reserved = `${bucket}/${target}`;
  uploading.add(reserved);

  let received = 0;
  const counter = new Transform({
    transform(chunk, _encoding, done) {
      received += chunk.length;
      onBytes(chunk.length);
      done(received > size ? new Interrupted() : null, chunk);
    },
    flush(done) {
      done(received === size ? null : new Interrupted());
    },
  });
  // Megszakadt feltöltésnél a putObject magától nem áll le, ezért a beolvasást külön figyeljük.
  const reading = pipeline(body ? Readable.fromWeb(body as never) : Readable.from([]), counter);
  const sending = client().putObject(bucket, target, counter, size, {
    'content-type': mime.lookup(target) || 'application/octet-stream',
  });
  sending.catch(() => {});
  try {
    await Promise.all([reading, sending]);
  } catch (error) {
    counter.destroy();
    // A félbemaradt darabok ne foglaljanak helyet a szerveren.
    if (size > PART_SIZE) await client().removeIncompleteUpload(bucket, target).catch(() => {});
    throw error;
  } finally {
    uploading.delete(reserved);
  }
  return target;
}

export async function remove(bucket: string, path: string) {
  await client().removeObject(bucket, path);
}
