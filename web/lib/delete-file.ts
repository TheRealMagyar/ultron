import 'server-only';
import { rightsFor } from './access';
import { record } from './activity';
import { query } from './db';
import { remove, stat } from './files';
import { removeLink } from './public-links';
import { accessOf, type User } from './session';

/** Deletes a file with its shares and link. False if it does not exist or the user may not delete it. */
export async function deleteFileOf(user: User, bucket: string, path: string): Promise<boolean> {
  if (!bucket || !path || path.endsWith('/')) return false;
  if (!rightsFor(await accessOf(user), bucket, path).delete || !await stat(bucket, path)) return false;
  await remove(bucket, path);
  // A file that later gets the same name must not be shared automatically.
  await query("DELETE FROM shares WHERE kind = 'file' AND bucket = $1 AND path = $2", [bucket, path]);
  await removeLink(bucket, path);
  await record('file.deleted', { user, target: `${bucket}/${path}` });
  return true;
}
