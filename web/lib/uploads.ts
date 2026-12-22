import 'server-only';
import { randomUUID } from 'node:crypto';
import { statfs } from 'node:fs/promises';
import mime from 'mime-types';
import { numberedPath } from './access';
import { client, stat } from './files';
import { PART_SIZE } from './links';

// A böngésző darabokban küldi a fájlt: a Cloudflare 100 MB-nál nagyobb kérést nem enged át,
// és így egy megszakadt darabot elég újraküldeni. A darabokat a MinIO rakja össze.

// Ennyi helynek mindig maradnia kell, hogy az adatbázis és a rendszer ne álljon le.
const KEEP_FREE = 5 * 1024 ** 3;
// Minden érkező darab a memóriában van, ezért kevés feltöltés mehet egyszerre.
const MAX_UPLOADS = 6;
const MAX_UPLOADS_PER_USER = 2;
// Aki bezárta a lapot, ne foglalja a helyet.
const IDLE_MS = 2 * 60_000;

type Upload = {
  userId: number;
  bucket: string;
  path: string;
  size: number;
  multipartId: string;
  etags: Map<number, string>;
  busy: boolean;
  lastUsed: number;
};

export class NotEnoughSpace extends Error {}
export class Interrupted extends Error {}
export class TooMany extends Error {}
export class UnknownUpload extends Error {}

const store = globalThis as { homeServerUploads?: Map<string, Upload> };
const uploads = store.homeServerUploads ??= new Map<string, Upload>();

const partsOf = (size: number) => Math.max(1, Math.ceil(size / PART_SIZE));
const partLength = (size: number, part: number) => Math.min(PART_SIZE, size - (part - 1) * PART_SIZE);

/** A futó feltöltések hátralévő részét is levonja, különben együtt túltölthetnék a lemezt. */
async function hasSpace(): Promise<boolean> {
  const { bavail, bsize } = await statfs('/');
  const expected = [...uploads.values()].reduce((sum, { size, etags }) => sum + size - etags.size * PART_SIZE, 0);
  return bavail * bsize - expected >= KEEP_FREE;
}

/** Megkezdi a feltöltést. Meglévő fájlt sosem ír felül: ilyenkor sorszámozott nevet ad. */
export async function begin(userId: number, bucket: string, wanted: string, size: number) {
  for (const [id, upload] of uploads) {
    if (!upload.busy && Date.now() - upload.lastUsed > IDLE_MS) await cancel(upload.userId, id);
  }
  const own = [...uploads.values()].filter((upload) => upload.userId === userId).length;
  if (uploads.size >= MAX_UPLOADS || own >= MAX_UPLOADS_PER_USER) throw new TooMany();

  const id = randomUUID();
  const upload: Upload = {
    userId, bucket, path: wanted, size, multipartId: '', etags: new Map(), busy: true, lastUsed: Date.now(),
  };
  uploads.set(id, upload);
  try {
    if (!await hasSpace()) throw new NotEnoughSpace();
    const isTaken = (path: string) => [...uploads.values()].some(
      (other) => other !== upload && other.bucket === bucket && other.path === path,
    );
    for (let count = 2; isTaken(upload.path) || await stat(bucket, upload.path); count += 1) {
      upload.path = numberedPath(wanted, count);
    }
    upload.multipartId = await client().initiateNewMultipartUpload(bucket, upload.path, {
      'content-type': mime.lookup(upload.path) || 'application/octet-stream',
    });
    return { id, path: upload.path };
  } catch (error) {
    uploads.delete(id);
    throw error;
  } finally {
    upload.busy = false;
  }
}

function find(userId: number, id: string): Upload {
  const upload = uploads.get(id);
  if (!upload || upload.userId !== userId) throw new UnknownUpload();
  return upload;
}

/** Hol tart a feltöltés, a jog újbóli ellenőrzéséhez. */
export function placeOf(userId: number, id: string) {
  const { bucket, path } = find(userId, id);
  return { bucket, path };
}

async function receive(body: ReadableStream<Uint8Array> | null, length: number): Promise<Buffer> {
  const chunks: Uint8Array[] = [];
  let received = 0;
  for await (const chunk of (body ?? []) as AsyncIterable<Uint8Array>) {
    received += chunk.length;
    if (received > length) break;
    chunks.push(chunk);
  }
  if (received !== length) throw new Interrupted();
  return Buffer.concat(chunks);
}

/** Egy feltöltésnek egyszerre csak egy darabja jöhet. Egy darab újra is küldhető. */
async function exclusively<Value>(upload: Upload, work: () => Promise<Value>): Promise<Value> {
  if (upload.busy) throw new TooMany();
  upload.busy = true;
  try {
    return await work();
  } finally {
    upload.busy = false;
    upload.lastUsed = Date.now();
  }
}

export async function savePart(userId: number, id: string, part: number, body: ReadableStream<Uint8Array> | null) {
  const upload = find(userId, id);
  if (!Number.isInteger(part) || part < 1 || part > partsOf(upload.size)) throw new UnknownUpload();
  await exclusively(upload, async () => {
    const data = await receive(body, partLength(upload.size, part));
    const { etag } = await client().uploadPart({
      bucketName: upload.bucket,
      objectName: upload.path,
      uploadID: upload.multipartId,
      partNumber: part,
      headers: { 'content-length': data.length },
    }, data);
    upload.etags.set(part, etag);
  });
}

export async function finish(userId: number, id: string): Promise<string> {
  const upload = find(userId, id);
  if (upload.etags.size !== partsOf(upload.size)) throw new Interrupted();
  await exclusively(upload, () => client().completeMultipartUpload(
    upload.bucket,
    upload.path,
    upload.multipartId,
    [...upload.etags].sort(([a], [b]) => a - b).map(([part, etag]) => ({ part, etag })),
  ));
  uploads.delete(id);
  return upload.path;
}

export async function cancel(userId: number, id: string) {
  const upload = find(userId, id);
  uploads.delete(id);
  // Ha ez nem sikerül, a MinIO egy nap után magától törli a félbemaradt darabokat.
  await client().abortMultipartUpload(upload.bucket, upload.path, upload.multipartId).catch(() => {});
}
