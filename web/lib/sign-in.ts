import 'server-only';
import { record } from './activity';
import { clientAddress } from './address';
import { Busy, checkPassword } from './crypto';
import { query } from './db';
import { Limiter } from './limit';
import { checkCode, countTry, endLogin, pendingLogin, startLogin } from './two-factor';

// Signing in with a password and a code, for the website and for the phone app.

const MINUTE = 60_000;

function makeLimits() {
  return {
    // The strict limit is per address, so a stranger's attempts do not lock out the owner of the account.
    byNameAndAddress: new Limiter(10, 15 * MINUTE),
    byAddress: new Limiter(60, 15 * MINUTE),
    byName: new Limiter(200, 15 * MINUTE),
    // Only someone who knows the password gets as far as the code, so a strict limit cannot lock out the owner by a stranger.
    codesByUser: new Limiter(30, 60 * MINUTE),
  };
}

// The website and the app are built separately and would each get their own copy of this module,
// and with it twice as many attempts.
const store = globalThis as { homeServerSignIns?: ReturnType<typeof makeLimits> };
const limits = store.homeServerSignIns ??= makeLimits();

export type SignInError = 'wrong' | 'too-many' | 'busy' | 'wrong-code' | 'expired';
export type SignIn = { userId: number } | { login: string } | { error: SignInError };

/** Checks the password. With two-factor sign-in on, it returns the token to send with the code. */
export async function signIn(typedName: string, typedPassword: string): Promise<SignIn> {
  const name = typedName.normalize('NFC').slice(0, 100);
  const password = typedPassword.slice(0, 200);
  const address = await clientAddress();
  if (!limits.byAddress.allow(address)) {
    await record('login.blocked');
    return { error: 'too-many' };
  }

  const [user] = await query<{ id: number; username: string; password_hash: string; disabled: boolean; two_factor: boolean }>(
    'SELECT id, username, password_hash, disabled, totp_secret IS NOT NULL AS two_factor FROM users WHERE lower(username) = lower($1)',
    [name],
  );
  // The id is the key, because several spellings can match the same name.
  const key = user ? String(user.id) : name.toLowerCase();
  const ownKey = `${key} ${address}`;
  if (!limits.byNameAndAddress.allow(ownKey) || !limits.byName.allow(key)) {
    await record('login.blocked', { user });
    return { error: 'too-many' };
  }
  try {
    if (!await checkPassword(password, user?.password_hash ?? null) || !user || user.disabled) {
      // The typed name is not kept if nobody has it, because people sometimes type their password there.
      await record('login.failed', { user });
      return { error: 'wrong' };
    }
  } catch (error) {
    if (error instanceof Busy) return { error: 'busy' };
    throw error;
  }
  limits.byNameAndAddress.clear(ownKey);
  limits.byName.clear(key);
  if (user.two_factor) return { login: await startLogin(user.id, user.password_hash) };
  await record('login.ok', { user });
  return { userId: user.id };
}

export async function nameOf(id: number) {
  return (await query<{ id: number; username: string }>('SELECT id, username FROM users WHERE id = $1', [id]))[0];
}

/** The second step: "login" is the token that signIn returned. */
export async function signInWithCode(login: string, code: string): Promise<{ userId: number } | { error: SignInError }> {
  const userId = await pendingLogin(login);
  if (!userId) return { error: 'expired' };
  const user = await nameOf(userId);
  if (!limits.codesByUser.allow(String(userId)) || !await countTry(login)) {
    await record('login.blocked', { user });
    return { error: 'too-many' };
  }
  if (!await checkCode(userId, code.slice(0, 40))) {
    await record('login.wrong-code', { user });
    return { error: 'wrong-code' };
  }
  limits.codesByUser.clear(String(userId));
  await endLogin(login);
  await record('login.ok', { user });
  return { userId };
}
