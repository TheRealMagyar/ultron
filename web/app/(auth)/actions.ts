'use server';

import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { record } from '@/lib/activity';
import { Busy } from '@/lib/crypto';
import { isDuplicate, query } from '@/lib/db';
import { Limiter } from '@/lib/limit';
import { clientAddress } from '@/lib/address';
import { getT } from '@/lib/look';
import { BadCode, register } from '@/lib/register';
import { createResetLink, resetPassword } from '@/lib/resets';
import { text, type Result } from '@/lib/result';
import { startSession } from '@/lib/session';
import { sendMail } from '@/lib/settings';
import { nameOf, signIn, signInWithCode, type SignInError } from '@/lib/sign-in';
import { clearLoginCookie, loginCookie, setLoginCookie } from '@/lib/two-factor';
import { cleanEmail, cleanUsername, passwordProblem } from '@/lib/validate';

const MINUTE = 60_000;
const codesByAddress = new Limiter(30, 15 * MINUTE);
const resetsByUser = new Limiter(3, 60 * MINUTE);
const resetsByAddress = new Limiter(10, 60 * MINUTE);

const TOO_MANY = 'Too many attempts. Wait a few minutes and try again.';
const BUSY = 'The server is busy. Try again a little later.';

// Spaces in the password are kept.
const secret = (form: FormData, name: string) => String(form.get(name) ?? '');

const SIGN_IN_ERRORS: Record<SignInError, string> = {
  wrong: 'Wrong username or password.',
  'too-many': TOO_MANY,
  busy: BUSY,
  'wrong-code': 'This code is wrong or has expired. Wait for the next one and try again.',
  expired: 'This code is wrong or has expired. Wait for the next one and try again.',
};

export async function login(_previous: Result, form: FormData): Promise<Result> {
  const result = await signIn(text(form, 'username'), secret(form, 'password'));
  if ('error' in result) return { error: (await getT())(SIGN_IN_ERRORS[result.error]) };
  if ('login' in result) {
    await setLoginCookie(result.login);
    redirect('/login/code');
  }
  await startSession(result.userId);
  redirect('/files');
}

export async function enterCode(_previous: Result, form: FormData): Promise<Result> {
  const result = await signInWithCode(await loginCookie(), text(form, 'code'));
  if ('error' in result) {
    if (result.error === 'expired') redirect('/login');
    return { error: (await getT())(SIGN_IN_ERRORS[result.error]) };
  }
  await clearLoginCookie();
  await startSession(result.userId);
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
  await sendMail(user.email, t('Ultron: new password'), t(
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
