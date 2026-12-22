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

/** A mostani jelszó ellenőrzése. A hiba szövegét adja, vagy null értéket. */
async function wrongPassword(user: User, form: FormData): Promise<string | null> {
  const key = String(user.id);
  if (!checks.allow(key)) return 'Túl sok próbálkozás. Várj néhány percet, és próbáld újra.';
  const [row] = await query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [user.id]);
  try {
    if (!await checkPassword(String(form.get('current') ?? '').slice(0, 200), row?.password_hash ?? null)) {
      return 'A mostani jelszó hibás.';
    }
  } catch (error) {
    if (error instanceof Busy) return 'A szerver most túlterhelt. Próbáld újra egy kicsit később.';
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
    ?? (password === String(form.get('again') ?? '') ? null : 'A két jelszó nem egyezik.')
    ?? await wrongPassword(user, form);
  if (problem) return { error: t(problem) };
  try {
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [await hashPassword(password), user.id]);
  } catch (error) {
    if (error instanceof Busy) return { error: t('A szerver most túlterhelt. Próbáld újra egy kicsit később.') };
    throw error;
  }
  await endOtherSessions(user.id);
  return { ok: t('Az új jelszó él. A többi eszközödön újra be kell lépned.') };
}

export async function changeEmail(_previous: Result, form: FormData): Promise<Result> {
  const user = await requireUser();
  const t = await getT();
  const typed = text(form, 'email');
  const email = typed ? cleanEmail(typed) : null;
  if (typed && !email) return { error: t('Ez az e-mail-cím hibás.') };
  const problem = await wrongPassword(user, form);
  if (problem) return { error: t(problem) };
  try {
    await query('UPDATE users SET email = $1 WHERE id = $2', [email, user.id]);
  } catch (error) {
    if (isDuplicate(error)) return { error: t('Ez az e-mail-cím már foglalt.') };
    throw error;
  }
  // A régi címre küldött linkek ne működjenek tovább.
  await query('DELETE FROM resets WHERE user_id = $1', [user.id]);
  return { ok: t(email ? 'Az e-mail-címet elmentettem.' : 'Az e-mail-címet töröltem.') };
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
  redirect('/belepes');
}
