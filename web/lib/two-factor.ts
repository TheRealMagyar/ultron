import 'server-only';
import { randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import QRCode from 'qrcode';
import { cleanCode, hashToken, newInviteCode, newToken, seal, unseal } from './crypto';
import { query, transaction } from './db';
import { env } from './env';
import { setupAddress, stepOf, toBase32 } from './totp';

const COOKIE = 'hs_login';
const MINUTES = 5;
const MAX_TRIES = 5;
const RECOVERY_CODES = 10;

export type Setup = { qr: string; key: string };

const open = (sealed: string) => Buffer.from(unseal(sealed, env.secret), 'base64');

export async function hasTwoFactor(userId: number): Promise<boolean> {
  const [user] = await query<{ enabled: boolean }>('SELECT totp_secret IS NOT NULL AS enabled FROM users WHERE id = $1', [userId]);
  return user?.enabled ?? false;
}

export async function recoveryCodesLeft(userId: number): Promise<number> {
  const [row] = await query<{ count: number }>('SELECT count(*)::int AS count FROM recovery_codes WHERE user_id = $1', [userId]);
  return row?.count ?? 0;
}

/** Makes a new key. It only counts once a code made with it has been entered. */
export async function startSetup(userId: number, username: string): Promise<Setup> {
  const secret = randomBytes(20);
  await query('UPDATE users SET totp_pending = $2 WHERE id = $1 AND totp_secret IS NULL', [
    userId, seal(secret.toString('base64'), env.secret),
  ]);
  const image = await QRCode.toString(setupAddress(secret, username), { type: 'svg', margin: 2 });
  return {
    qr: `data:image/svg+xml;base64,${Buffer.from(image).toString('base64')}`,
    key: toBase32(secret).match(/.{1,4}/g)!.join(' '),
  };
}

/** Turns two-factor sign-in on and returns the recovery codes, or null if the code is wrong. */
export async function finishSetup(userId: number, code: string): Promise<string[] | null> {
  const [user] = await query<{ pending: string | null }>('SELECT totp_pending AS pending FROM users WHERE id = $1', [userId]);
  const step = user?.pending ? stepOf(open(user.pending), code) : null;
  if (!user?.pending || step === null) return null;
  const codes = Array.from({ length: RECOVERY_CODES }, newInviteCode);
  return transaction(async (client) => {
    const { rowCount } = await client.query(
      `UPDATE users SET totp_secret = totp_pending, totp_pending = NULL, totp_last_step = $3
       WHERE id = $1 AND totp_pending = $2 AND totp_secret IS NULL`,
      [userId, user.pending, step],
    );
    if (!rowCount) return null;
    await client.query('DELETE FROM recovery_codes WHERE user_id = $1', [userId]);
    await client.query('INSERT INTO recovery_codes SELECT $1, unnest($2::text[])', [userId, codes.map(hashToken)]);
    return codes;
  });
}

export async function turnOff(userId: number) {
  await transaction(async (client) => {
    await client.query('UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_last_step = 0 WHERE id = $1', [userId]);
    await client.query('DELETE FROM recovery_codes WHERE user_id = $1', [userId]);
  });
}

/** Accepts a code from the app or a recovery code. Either works only once. */
export async function checkCode(userId: number, typed: string): Promise<boolean> {
  const code = typed.replace(/\s/g, '');
  if (/^\d{6}$/.test(code)) {
    const [user] = await query<{ secret: string | null }>('SELECT totp_secret AS secret FROM users WHERE id = $1', [userId]);
    const step = user?.secret ? stepOf(open(user.secret), code) : null;
    if (step === null) return false;
    const used = await query('UPDATE users SET totp_last_step = $2 WHERE id = $1 AND totp_last_step < $2 RETURNING id', [userId, step]);
    return used.length > 0;
  }
  const used = await query('DELETE FROM recovery_codes WHERE user_id = $1 AND code_hash = $2 RETURNING user_id', [
    userId, hashToken(cleanCode(code)),
  ]);
  return used.length > 0;
}

/** The password was right: remembers it for a few minutes, until the code arrives. Returns the token of this sign-in. */
export async function startLogin(userId: number, passwordHash: string): Promise<string> {
  const token = newToken();
  await query('DELETE FROM logins WHERE expires_at < now()');
  await query(`INSERT INTO logins (token_hash, user_id, password_hash, expires_at) VALUES ($1, $2, $3, now() + interval '${MINUTES} minutes')`, [
    hashToken(token), userId, passwordHash,
  ]);
  return token;
}

/** Whose code is awaited, or null. A password changed in the meantime ends the sign-in. */
export async function pendingLogin(token: string): Promise<number | null> {
  if (!token) return null;
  const [login] = await query<{ id: number }>(
    `SELECT u.id FROM logins l JOIN users u ON u.id = l.user_id AND u.password_hash = l.password_hash
     WHERE l.token_hash = $1 AND l.expires_at > now() AND l.tries < ${MAX_TRIES} AND NOT u.disabled`,
    [hashToken(token)],
  );
  return login?.id ?? null;
}

/** Counts a try before the code is checked, so that parallel requests cannot get more of them. */
export async function countTry(token: string): Promise<boolean> {
  const rows = await query(`UPDATE logins SET tries = tries + 1 WHERE token_hash = $1 AND tries < ${MAX_TRIES} RETURNING user_id`, [hashToken(token)]);
  return rows.length > 0;
}

export async function endLogin(token: string) {
  await query('DELETE FROM logins WHERE token_hash = $1', [hashToken(token)]);
}

// In the browser the token of the sign-in is in a cookie. The phone app keeps it in memory.
export const loginCookie = async () => (await cookies()).get(COOKIE)?.value ?? '';

export async function setLoginCookie(token: string) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: (await headers()).get('x-forwarded-proto') === 'https',
    path: '/login',
    maxAge: MINUTES * 60,
  });
}

export async function clearLoginCookie() {
  (await cookies()).set(COOKIE, '', { path: '/login', maxAge: 0 });
}
