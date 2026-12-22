'use server';
import { revalidatePath } from 'next/cache';
import { rightsFor } from '@/lib/access';
import { record } from '@/lib/activity';
import { query } from '@/lib/db';
import { remove, stat } from '@/lib/files';
import { getT } from '@/lib/look';
import { removeLink } from '@/lib/public-links';
import type { Result } from '@/lib/result';
import { accessOf, requireUser } from '@/lib/session';

export async function deleteFile(bucket: string, path: string): Promise<Result> {
  const user = await requireUser();
  const t = await getT();
  const missing = { error: t('This file no longer exists, or you may not delete it.') };
  // The parameters come from the browser, so even their types are not certain.
  if (typeof bucket !== 'string' || typeof path !== 'string' || !bucket || !path || path.endsWith('/')) return missing;
  if (!rightsFor(await accessOf(user), bucket, path).delete) return missing;
  try {
    if (!await stat(bucket, path)) return missing;
    await remove(bucket, path);
  } catch (error) {
    console.error('Delete:', (error as Error).message);
    return { error: t('The file could not be deleted.') };
  }
  // A file that later gets the same name must not be shared automatically.
  await query("DELETE FROM shares WHERE kind = 'file' AND bucket = $1 AND path = $2", [bucket, path]);
  await removeLink(bucket, path);
  await record('file.deleted', { user, target: `${bucket}/${path}` });
  revalidatePath('/files');
  return {};
}
