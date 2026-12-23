'use server';
import { revalidatePath } from 'next/cache';
import { deleteFileOf } from '@/lib/delete-file';
import { getT } from '@/lib/look';
import type { Result } from '@/lib/result';
import { requireUser } from '@/lib/session';

export async function deleteFile(bucket: string, path: string): Promise<Result> {
  const user = await requireUser();
  const t = await getT();
  const missing = { error: t('This file no longer exists, or you may not delete it.') };
  // The parameters come from the browser, so even their types are not certain.
  if (typeof bucket !== 'string' || typeof path !== 'string') return missing;
  try {
    if (!await deleteFileOf(user, bucket, path)) return missing;
  } catch (error) {
    console.error('Delete:', (error as Error).message);
    return { error: t('The file could not be deleted.') };
  }
  revalidatePath('/files');
  return {};
}
