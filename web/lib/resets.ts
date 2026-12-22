import 'server-only';
import { hashPassword, hashToken, newToken } from './crypto';
import { query, transaction } from './db';
import { siteUrl } from './settings';

/** Egyszer használható link új jelszó megadásához, egy óráig érvényes. */
export async function createResetLink(userId: number): Promise<string> {
  const token = newToken();
  await query('DELETE FROM resets WHERE expires_at < now()');
  await query("INSERT INTO resets (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hashToken(token), userId]);
  return `${(await siteUrl()).replace(/\/+$/, '')}/uj-jelszo?token=${token}`;
}

/** Hamis, ha a link már nem érvényes. Sikernél a felhasználó mindenhonnan kijelentkezik. */
export async function resetPassword(token: string, password: string): Promise<boolean> {
  const found = await query('SELECT FROM resets WHERE token_hash = $1 AND expires_at > now()', [hashToken(token)]);
  if (!found.length) return false;
  const passwordHash = await hashPassword(password);
  return transaction(async (client) => {
    const { rows: [reset] } = await client.query<{ user_id: number }>(
      'DELETE FROM resets WHERE token_hash = $1 AND expires_at > now() RETURNING user_id',
      [hashToken(token)],
    );
    if (!reset) return false;
    await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, reset.user_id]);
    await client.query('DELETE FROM sessions WHERE user_id = $1', [reset.user_id]);
    await client.query('DELETE FROM resets WHERE user_id = $1', [reset.user_id]);
    return true;
  });
}
