import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Access, FileShare, Rank, TorrentShare } from './access';
import { hashToken, newToken } from './crypto';
import { query } from './db';

const COOKIE = 'hs_session';
const DAYS = 30;

export type User = { id: number; username: string; email: string | null; rank: Rank };

/** Makes a session and returns its token. The phone app keeps the token itself, the browser gets it in a cookie. */
export async function createSession(userId: number): Promise<string> {
  const token = newToken();
  await query('DELETE FROM sessions WHERE expires_at < now()');
  await query(`INSERT INTO sessions VALUES ($1, $2, now() + interval '${DAYS} days')`, [hashToken(token), userId]);
  await query('UPDATE users SET last_login = now() WHERE id = $1', [userId]);
  return token;
}

export async function startSession(userId: number) {
  (await cookies()).set(COOKIE, await createSession(userId), {
    httpOnly: true,
    sameSite: 'lax',
    // Behind a domain the proxy reports HTTPS. On the home network, by IP address, it is still HTTP.
    secure: (await headers()).get('x-forwarded-proto') === 'https',
    path: '/',
    maxAge: DAYS * 24 * 3600,
  });
}

/** The phone app sends its token in this header, which another website cannot make a browser send. */
export async function appToken(): Promise<string | null> {
  return /^Bearer ([\w-]{43})$/.exec((await headers()).get('authorization') ?? '')?.[1] ?? null;
}

const currentToken = async () => await appToken() ?? (await cookies()).get(COOKIE)?.value;

export async function endSession() {
  const token = await currentToken();
  if (token) await query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  (await cookies()).delete(COOKIE);
}

/** The password has changed: every other session and pending password link becomes invalid. */
export async function endOtherSessions(userId: number) {
  const token = await currentToken() ?? '';
  await query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [userId, hashToken(token)]);
  await query('DELETE FROM resets WHERE user_id = $1', [userId]);
}

export const currentUser = cache(async (): Promise<User | null> => {
  const token = await currentToken();
  if (!token) return null;
  const [user] = await query<User>(
    `SELECT u.id, u.username, u.email, to_jsonb(r) AS rank
     FROM sessions s JOIN users u ON u.id = s.user_id JOIN ranks r ON r.id = u.rank_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND NOT u.disabled`,
    [hashToken(token)],
  );
  return user ?? null;
});

export async function requireUser(): Promise<User> {
  return await currentUser() ?? redirect('/login');
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (!user.rank.admin) redirect('/files');
  return user;
}

export async function accessOf(user: User): Promise<Access> {
  if (user.rank.admin) return { rank: user.rank, files: [], torrents: [] };
  const shares = await query<FileShare & { kind: 'file' | 'torrent' }>(
    'SELECT kind, bucket, path, download, upload, delete FROM shares WHERE user_id = $1 OR rank_id = $2',
    [user.id, user.rank.id],
  );
  return {
    rank: user.rank,
    files: shares.filter((share) => share.kind === 'file'),
    torrents: shares
      .filter((share) => share.kind === 'torrent')
      .map((share): TorrentShare => ({ hash: share.path, download: share.download })),
  };
}
