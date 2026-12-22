'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Busy, checkPassword, hashPassword } from '@/lib/crypto';
import { isDuplicate, query } from '@/lib/db';
import { Limiter } from '@/lib/limit';
import { getT } from '@/lib/look';
import { text, type Result } from '@/lib/result';
import { endOtherSessions, endSession, requireUser, type User } from '@/lib/session';
import { cleanEmail, passwordProblem } from '@/lib/validate';

const checks = new Limiter(10, 15 * 60_000);

/** Checks the current password. Returns the error text or null. */
async function wrongPassword(user: User, form: FormData): Promise<string | null> {
  const key = String(user.id);
  if (!checks.allow(key)) return 'Too many attempts. Wait a few minutes and try again.';
  const [row] = await query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [user.id]);
  try {
    if (!await checkPassword(String(form.get('current') ?? '').slice(0, 200), row?.password_hash ?? null)) {
      return 'The current password is wrong.';
    }
  } catch (error) {
    if (error instanceof Busy) return 'The server is busy. Try again a little later.';
    throw error;
  }
  checks.clear(key);
  return null;
}

export async function changePassword(_previous: Result, form: FormData): Promise<Result> {
  const user = await requireUser();
  const t = await getT();
  const password = String(form.get('password') ?? '');
  const problem = passwordProblem(password, user.username)
    ?? (password === String(form.get('again') ?? '') ? null : 'The two passwords do not match.')
    ?? await wrongPassword(user, form);
  if (problem) return { error: t(problem) };
  try {
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [await hashPassword(password), user.id]);
  } catch (error) {
    if (error instanceof Busy) return { error: t('The server is busy. Try again a little later.') };
    throw error;
  }
  await endOtherSessions(user.id);
  return { ok: t('Your new password is set. You need to sign in again on your other devices.') };
}

export async function changeEmail(_previous: Result, form: FormData): Promise<Result> {
  const user = await requireUser();
  const t = await getT();
  const typed = text(form, 'email');
  const email = typed ? cleanEmail(typed) : null;
  if (typed && !email) return { error: t('This email address is not valid.') };
  const problem = await wrongPassword(user, form);
  if (problem) return { error: t(problem) };
  try {
    await query('UPDATE users SET email = $1 WHERE id = $2', [email, user.id]);
  } catch (error) {
    if (isDuplicate(error)) return { error: t('This email address is already in use.') };
    throw error;
  }
  // Links sent to the old address must stop working.
  await query('DELETE FROM resets WHERE user_id = $1', [user.id]);
  return { ok: t(email ? 'Email address saved.' : 'Email address removed.') };
}

export async function saveLook(_previous: Result, form: FormData): Promise<Result> {
  await requireUser();
  const store = await cookies();
  const choices = { lang: ['hu', 'en'], theme: ['dark', 'extra'], planet: ['earth', 'mars'] };
  for (const [name, allowed] of Object.entries(choices)) {
    const value = text(form, name);
    if (allowed.includes(value)) store.set(name, value, { path: '/', maxAge: 365 * 24 * 3600, sameSite: 'lax', httpOnly: true });
  }
  return {};
}

export async function signOut() {
  await endSession();
  redirect('/login');
}
