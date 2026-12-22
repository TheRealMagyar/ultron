'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { record } from '@/lib/activity';
import { Busy, hashPassword } from '@/lib/crypto';
import { isDuplicate, query } from '@/lib/db';
import { getT } from '@/lib/look';
import { text, type Result } from '@/lib/result';
import { currentUser, endOtherSessions, endSession, requireUser } from '@/lib/session';
import { cleanEmail, passwordProblem } from '@/lib/validate';
import { wrongPassword } from './password';

export async function changePassword(_previous: Result, form: FormData): Promise<Result> {
  const user = await requireUser();
  const t = await getT();
  const password = String(form.get('password') ?? '');
  const problem = passwordProblem(password, user.username)
    ?? (password === String(form.get('again') ?? '') ? null : 'The two passwords do not match.')
    ?? await wrongPassword(user.id, form);
  if (problem) return { error: t(problem) };
  try {
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [await hashPassword(password), user.id]);
  } catch (error) {
    if (error instanceof Busy) return { error: t('The server is busy. Try again a little later.') };
    throw error;
  }
  await endOtherSessions(user.id);
  await record('password.changed', { user });
  return { ok: t('Your new password is set. You need to sign in again on your other devices.') };
}

export async function changeEmail(_previous: Result, form: FormData): Promise<Result> {
  const user = await requireUser();
  const t = await getT();
  const typed = text(form, 'email');
  const email = typed ? cleanEmail(typed) : null;
  if (typed && !email) return { error: t('This email address is not valid.') };
  const problem = await wrongPassword(user.id, form);
  if (problem) return { error: t(problem) };
  try {
    await query('UPDATE users SET email = $1 WHERE id = $2', [email, user.id]);
  } catch (error) {
    if (isDuplicate(error)) return { error: t('This email address is already in use.') };
    throw error;
  }
  // Links sent to the old address must stop working.
  await query('DELETE FROM resets WHERE user_id = $1', [user.id]);
  await record('email.changed', { user });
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
  const user = await currentUser();
  await endSession();
  if (user) await record('logout', { user });
  redirect('/login');
}
