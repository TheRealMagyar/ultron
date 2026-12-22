import 'server-only';
import { cleanCode, hashPassword, hashToken, sameText } from './crypto';
import { query, transaction } from './db';
import { env } from './env';

export class BadCode extends Error {}

const isAdminKey = (code: string) => env.adminKey !== null && sameText(cleanCode(env.adminKey), cleanCode(code));

const USABLE = 'code_hash = $1 AND uses < max_uses AND expires_at > now()';

/** The password is hashed only for a valid code, because hashing is expensive on the Pi. */
async function looksUsable(code: string) {
  if (isAdminKey(code)) return true;
  return (await query(`SELECT FROM invites WHERE ${USABLE}`, [hashToken(cleanCode(code))])).length > 0;
}

export async function register(code: string, username: string, password: string, email: string | null): Promise<number> {
  if (!await looksUsable(code)) throw new BadCode();
  const passwordHash = await hashPassword(password);
  return transaction(async (client) => {
    let rankId: number | undefined;
    if (isAdminKey(code)) {
      // The lock makes sure that only one of two simultaneous requests can become admin.
      const { rows: [rank] } = await client.query<{ id: number }>('SELECT id FROM ranks WHERE admin ORDER BY id LIMIT 1 FOR UPDATE');
      const { rowCount } = await client.query('SELECT FROM users u JOIN ranks r ON r.id = u.rank_id WHERE r.admin LIMIT 1');
      if (!rowCount) rankId = rank?.id;
    } else {
      const { rows: [invite] } = await client.query<{ rank_id: number }>(
        `UPDATE invites SET uses = uses + 1 WHERE ${USABLE} RETURNING rank_id`,
        [hashToken(cleanCode(code))],
      );
      rankId = invite?.rank_id;
    }
    if (rankId === undefined) throw new BadCode();
    const { rows: [user] } = await client.query<{ id: number }>(
      'INSERT INTO users (username, password_hash, email, rank_id) VALUES ($1, $2, $3, $4) RETURNING id',
      [username, passwordHash, email, rankId],
    );
    return user!.id;
  });
}
