'use server';

import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { record } from '@/lib/activity';
import { Busy, checkPassword } from '@/lib/crypto';
import { isDuplicate, query } from '@/lib/db';
import { Limiter } from '@/lib/limit';
import { clientAddress } from '@/lib/address';
import { getT } from '@/lib/look';
import { BadCode, register } from '@/lib/register';
import { createResetLink, resetPassword } from '@/lib/resets';
import { text, type Result } from '@/lib/result';
import { startSession } from '@/lib/session';
import { checkCode, countTry, endLogin, pendingLogin, startLogin } from '@/lib/two-factor';
import { sendMail } from '@/lib/settings';
import { cleanEmail, cleanUsername, passwordProblem } from '@/lib/validate';

const MINUTE = 60_000;
// The strict limit is per address, so a stranger's attempts do not lock out the owner of the account.
const loginsByNameAndAddress = new Limiter(10, 15 * MINUTE);
const loginsByAddress = new Limiter(60, 15 * MINUTE);
const loginsByName = new Limiter(200, 15 * MINUTE);
// Only someone who knows the password gets as far as the code, so a strict limit cannot lock out the owner by a stranger.
const codesByUser = new Limiter(30, 60 * MINUTE);
const codesByAddress = new Limiter(30, 15 * MINUTE);
const resetsByUser = new Limiter(3, 60 * MINUTE);
const resetsByAddress = new Limiter(10, 60 * MINUTE);

const TOO_MANY = 'Too many attempts. Wait a few minutes and try again.';
const BUSY = 'The server is busy. Try again a little later.';

// Spaces in the password are kept.
const secret = (form: FormData, name: string) => String(form.get(name) ?? '');

export async function login(_previous: Result, form: FormData): Promise<Result> {
  const t = await getT();
  const name = text(form, 'username').normalize('NFC').slice(0, 100);
  const password = secret(form, 'password').slice(0, 200);
  const address = await clientAddress();
  if (!loginsByAddress.allow(address)) {
    await record('login.blocked');
    return { error: t(TOO_MANY) };
  }

  const [user] = await query<{ id: number; username: string; password_hash: string; disabled: boolean; two_factor: boolean }>(
    'SELECT id, username, password_hash, disabled, totp_secret IS NOT NULL AS two_factor FROM users WHERE lower(username) = lower($1)',
    [name],
  );
  // The id is the key, because several spellings can match the same name.
  const key = user ? String(user.id) : name.toLowerCase();
  const ownKey = `${key} ${address}`;
  if (!loginsByNameAndAddress.allow(ownKey) || !loginsByName.allow(key)) {
    await record('login.blocked', { user });
    return { error: t(TOO_MANY) };
  }
  try {
    if (!await checkPassword(password, user?.password_hash ?? null) || !user || user.disabled) {
      // The typed name is not kept if nobody has it, because people sometimes type their password there.
      await record('login.failed', { user });
      return { error: t('Wrong username or password.') };
    }
  } catch (error) {
    if (error instanceof Busy) return { error: t(BUSY) };
    throw error;
  }
  loginsByNameAndAddress.clear(ownKey);
  loginsByName.clear(key);
  if (user.two_factor) {
    await startLogin(user.id, user.password_hash);
    redirect('/login/code');
  }
  await startSession(user.id);
  await record('login.ok', { user });
  redirect('/files');
}

async function nameOf(id: number) {
  return (await query<{ id: number; username: string }>('SELECT id, username FROM users WHERE id = $1', [id]))[0];
}

export async function enterCode(_previous: Result, form: FormData): Promise<Result> {
  const t = await getT();
  const userId = await pendingLogin();
  if (!userId) redirect('/login');
  const user = await nameOf(userId);
  if (!codesByUser.allow(String(userId)) || !await countTry()) {
    await record('login.blocked', { user });
    return { error: t(TOO_MANY) };
  }
  if (!await checkCode(userId, text(form, 'code').slice(0, 40))) {
    await record('login.wrong-code', { user });
    return { error: t('This code is wrong or has expired. Wait for the next one and try again.') };
  }
  codesByUser.clear(String(userId));
  await endLogin();
  await startSession(userId);
  await record('login.ok', { user });
  redirect('/files');
}

export async function signUp(_previous: Result, form: FormData): Promise<Result> {
  const t = await getT();
  if (!codesByAddress.allow(await clientAddress())) return { error: t(TOO_MANY) };
  const username = cleanUsername(text(form, 'username'));
  if (!username) return { error: t('A username is 3–32 characters: letters, numbers, dots, hyphens or underscores, starting with a letter or number.') };
  const password = secret(form, 'password');
  const problem = passwordProblem(password, username);
  if (problem) return { error: t(problem) };
  if (password !== secret(form, 'again')) return { error: t('The two passwords do not match.') };
  const typedEmail = text(form, 'email');
  const email = typedEmail ? cleanEmail(typedEmail) : null;
  if (typedEmail && !email) return { error: t('This email address is not valid.') };

  let userId: number;
  try {
    userId = await register(text(form, 'code').slice(0, 100), username, password, email);
  } catch (error) {
    if (error instanceof BadCode) return { error: t('This invite code is not valid, has expired or was already used.') };
    if (error instanceof Busy) return { error: t(BUSY) };
    if (isDuplicate(error)) {
      return { error: t(error.constraint === 'users_email' ? 'This email address is already in use.' : 'This username is taken.') };
    }
    throw error;
  }
  await startSession(userId);
  await record('user.registered', { user: { id: userId, username } });
  redirect('/files');
}

async function mailReset(name: string) {
  const t = await getT();
  const [user] = await query<{ id: number; username: string; email: string }>(
    `SELECT id, username, email FROM users
     WHERE (lower(username) = lower($1) OR lower(email) = lower($1)) AND email IS NOT NULL AND NOT disabled
     ORDER BY lower(username) = lower($1) DESC LIMIT 1`,
    [name],
  );
  if (!user || !resetsByUser.allow(String(user.id))) return;
  const link = await createResetLink(user.id);
  await sendMail(user.email, t('Home Server: new password'), t(
    'Hi {name}!\n\nYou can choose a new password with this link. It works once and is valid for one hour:\n\n{link}\n\nIf you did not ask for it, you can ignore this email. Your password has not changed.',
    { name: user.username, link },
  ));
}

export async function forgot(_previous: Result, form: FormData): Promise<Result> {
  const t = await getT();
  const name = text(form, 'name').normalize('NFC').slice(0, 254);
  if (!name) return { error: t('Enter your username or email address.') };
  if (!resetsByAddress.allow(await clientAddress())) return { error: t(TOO_MANY) };
  // The work runs after the reply, so neither its text nor its timing reveals who is registered.
  after(() => mailReset(name).catch((error: Error) => console.error('Sending password link:', error.message)));
  return { ok: t('If such an account has an email address, the email will arrive soon. If it does not, ask the admin for a link.') };
}

export async function choosePassword(_previous: Result, form: FormData): Promise<Result> {
  const t = await getT();
  if (!codesByAddress.allow(await clientAddress())) return { error: t(TOO_MANY) };
  const password = secret(form, 'password');
  const problem = passwordProblem(password);
  if (problem) return { error: t(problem) };
  if (password !== secret(form, 'again')) return { error: t('The two passwords do not match.') };
  try {
    const userId = await resetPassword(text(form, 'token'), password);
    if (userId === null) return { error: t('This link is no longer valid. Request a new one.') };
    await record('password.reset', { user: await nameOf(userId) });
  } catch (error) {
    if (error instanceof Busy) return { error: t(BUSY) };
    throw error;
  }
  redirect('/login?new=1');
}
