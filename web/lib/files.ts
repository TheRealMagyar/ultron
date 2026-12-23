import 'server-only';
import type { Readable } from 'node:stream';
import { Client } from 'minio';
import { canSee, rightsFor, type Access, type Rights } from './access';
import { env } from './env';

const store = globalThis as { homeServerFiles?: Client };

export function client(): Client {
  store.homeServerFiles ??= new Client({ ...env.minio, useSSL: false });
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

export async function listBuckets(access: Access): Promise<string[]> {
  const buckets = await client().listBuckets();
  return buckets.map((bucket) => bucket.name).filter((name) => canSee(access, name, ''));
}

export async function listFolder(access: Access, bucket: string, folder: string): Promise<Entry[]> {
  const entries: Entry[] = [];
  for await (const item of client().listObjectsV2(bucket, folder, false)) {
    const path: string = item.prefix ?? item.name;
    // An empty folder is marked by an empty object of the same name.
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

/** False if there is one with this name already. */
export async function createBucket(name: string): Promise<boolean> {
  if (await client().bucketExists(name)) return false;
  await client().makeBucket(name);
  return true;
}

/** Only an empty bucket: MinIO itself refuses the others, so no file can be lost. */
export async function removeBucket(name: string): Promise<boolean> {
  try {
    await client().removeBucket(name);
    return true;
  } catch (error) {
    if ((error as { code?: string } | null)?.code === 'BucketNotEmpty') return false;
    throw error;
  }
}

export async function remove(bucket: string, path: string) {
  await client().removeObject(bucket, path);
}
