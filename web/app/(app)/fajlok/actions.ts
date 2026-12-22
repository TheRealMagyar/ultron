'use server';
import { revalidatePath } from 'next/cache';
import { rightsFor } from '@/lib/access';
import { query } from '@/lib/db';
import { remove, stat } from '@/lib/files';
import { getT } from '@/lib/look';
import type { Result } from '@/lib/result';
import { accessOf, requireUser } from '@/lib/session';

export async function deleteFile(bucket: string, path: string): Promise<Result> {
  const user = await requireUser();
  const t = await getT();
  const missing = { error: t('Ez a fájl már nincs meg, vagy nem törölheted.') };
  // A paraméterek a böngészőből jönnek, a típusuk sem biztos.
  if (typeof bucket !== 'string' || typeof path !== 'string' || !bucket || !path || path.endsWith('/')) return missing;
  if (!rightsFor(await accessOf(user), bucket, path).delete) return missing;
  try {
    if (!await stat(bucket, path)) return missing;
    await remove(bucket, path);
  } catch (error) {
    console.error('Törlés:', (error as Error).message);
    return { error: t('A törlés nem sikerült.') };
  }
  // Ha később azonos nevű fájl kerül ide, az ne legyen magától megosztva.
  await query("DELETE FROM shares WHERE kind = 'file' AND bucket = $1 AND path = $2", [bucket, path]);
  revalidatePath('/fajlok');
  return {};
}
