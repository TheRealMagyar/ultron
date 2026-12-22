import 'server-only';
import { randomBytes } from 'node:crypto';
import { cache } from 'react';
import { hashToken, seal, unseal } from './crypto';
import { query } from './db';
import { env } from './env';
import type { Lifetime } from './expiry';
import { stat } from './files';
import { publicPage } from './links';
import { siteUrl } from './settings';

// Links that let anyone view a single file without an account.

const TOKEN = /^[\w-]{22}$/;
// An expired link counts as missing at once, even before the cleanup deletes it.
const VALID = '(expires_at IS NULL OR expires_at > now())';

export type Preview = { width: number; height: number; poster: Buffer };
export type PublicLink = { id: number; bucket: string; path: string; expiresAt: Date | null };
export type FoundLink = { url: string; expiresAt: Date | null };
export type PublicFile = Omit<PublicLink, 'expiresAt'> & {
  name: string; size: number; etag: string; modified: Date; width: number | null; height: number | null; hasPoster: boolean;
};

export const listLinks = () => query<PublicLink>(
  `SELECT id, bucket, path, expires_at AS "expiresAt" FROM links WHERE ${VALID} ORDER BY bucket, path`,
);

async function addressOf(token: string) {
  return `${(await siteUrl()).replace(/\/+$/, '')}${publicPage(token)}`;
}

/**
 * The file's link, or null. The link of an earlier file with the same name does not count.
 * The address is empty for a link made in the desktop app, which does not have the key for sealing the token.
 */
export async function findLink(bucket: string, path: string): Promise<FoundLink | null> {
  const [link] = await query<{ token: string; etag: string; expiresAt: Date | null }>(
    `SELECT sealed_token AS token, etag, expires_at AS "expiresAt" FROM links WHERE bucket = $1 AND path = $2 AND ${VALID}`,
    [bucket, path],
  );
  if (!link || (await stat(bucket, path))?.etag !== link.etag) return null;
  return { url: link.token && await addressOf(unseal(link.token, env.secret)), expiresAt: link.expiresAt };
}

/** Creates the link, or null if there is no such file. A previous link of the place stops working. */
export async function createLink(
  bucket: string, path: string, lifetime: Lifetime, preview: Preview | null,
): Promise<FoundLink | null> {
  const file = await stat(bucket, path);
  if (!file) return null;
  const token = randomBytes(16).toString('base64url');
  // The token is sealed, so reading the database is not enough to open the shared files.
  const [link] = await query<{ expiresAt: Date | null }>(
    `INSERT INTO links (token_hash, sealed_token, bucket, path, etag, width, height, poster, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now() + make_interval(mins => $9::integer))
     ON CONFLICT (bucket, path) DO UPDATE SET token_hash = excluded.token_hash, sealed_token = excluded.sealed_token,
       etag = excluded.etag, width = excluded.width, height = excluded.height, poster = excluded.poster,
       expires_at = excluded.expires_at, created_at = now()
     RETURNING expires_at AS "expiresAt"`,
    [
      hashToken(token), seal(token, env.secret), bucket, path, file.etag,
      preview?.width ?? null, preview?.height ?? null, preview?.poster ?? null, lifetime,
    ],
  );
  return { url: await addressOf(token), expiresAt: link!.expiresAt };
}

/** Gives the link a new time, counted from now. The address stays the same. False if the link is gone. */
export async function setLifetime(bucket: string, path: string, lifetime: Lifetime): Promise<boolean> {
  const changed = await query(
    `UPDATE links SET expires_at = now() + make_interval(mins => $3::integer) WHERE bucket = $1 AND path = $2 AND ${VALID} RETURNING id`,
    [bucket, path, lifetime],
  );
  return changed.length > 0;
}

export async function deleteExpiredLinks() {
  await query('DELETE FROM links WHERE expires_at <= now()');
}

export async function removeLink(bucket: string, path: string) {
  await query('DELETE FROM links WHERE bucket = $1 AND path = $2', [bucket, path]);
}

/** The shared file, or null. A new file with the same name is not shared by the old link. */
export const openLink = cache(async (token: string): Promise<PublicFile | null> => {
  if (!TOKEN.test(token)) return null;
  const [link] = await query<Omit<PublicFile, 'name' | 'size' | 'modified'>>(
    `SELECT id, bucket, path, etag, width, height, poster IS NOT NULL AS "hasPoster"
     FROM links WHERE token_hash = $1 AND ${VALID}`,
    [hashToken(token)],
  );
  if (!link) return null;
  const file = await stat(link.bucket, link.path);
  if (file?.etag !== link.etag) return null;
  return { ...link, ...file, name: link.path.slice(link.path.lastIndexOf('/') + 1) };
});

export async function posterOf(id: number): Promise<Buffer | null> {
  const [link] = await query<{ poster: Buffer | null }>('SELECT poster FROM links WHERE id = $1', [id]);
  return link?.poster ?? null;
}
