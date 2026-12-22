'use server';

import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { Busy, checkPassword } from '@/lib/crypto';
import { isDuplicate, query } from '@/lib/db';
import { Limiter } from '@/lib/limit';
import { clientAddress } from '@/lib/address';
import { getT } from '@/lib/look';
import { BadCode, register } from '@/lib/register';
import { createResetLink, resetPassword } from '@/lib/resets';
import { text, type Result } from '@/lib/result';
import { startSession } from '@/lib/session';
import { sendMail } from '@/lib/settings';
import { cleanEmail, cleanUsername, passwordProblem } from '@/lib/validate';

const MINUTE = 60_000;
// Címenként szigorú a határ, így idegen próbálkozása nem zárja ki a fiók gazdáját.
const loginsByNameAndAddress = new Limiter(10, 15 * MINUTE);
const loginsByAddress = new Limiter(60, 15 * MINUTE);
const loginsByName = new Limiter(200, 15 * MINUTE);
const codesByAddress = new Limiter(30, 15 * MINUTE);
const resetsByUser = new Limiter(3, 60 * MINUTE);
const resetsByAddress = new Limiter(10, 60 * MINUTE);

const TOO_MANY = 'Túl sok próbálkozás. Várj néhány percet, és próbáld újra.';
const BUSY = 'A szerver most túlterhelt. Próbáld újra egy kicsit később.';

// A jelszó szóközeit nem vágjuk le.
const secret = (form: FormData, name: string) => String(form.get(name) ?? '');

export async function login(_previous: Result, form: FormData): Promise<Result> {
  const t = await getT();
  const name = text(form, 'username').normalize('NFC').slice(0, 100);
  const password = secret(form, 'password').slice(0, 200);
  const address = await clientAddress();
  if (!loginsByAddress.allow(address)) return { error: t(TOO_MANY) };

  const [user] = await query<{ id: number; password_hash: string; disabled: boolean }>(
    'SELECT id, password_hash, disabled FROM users WHERE lower(username) = lower($1)',
    [name],
  );
  // Az azonosító a kulcs, mert ugyanazt a nevet többféle írásmóddal is meg lehet találni.
  const key = user ? String(user.id) : name.toLowerCase();
  const ownKey = `${key} ${address}`;
  if (!loginsByNameAndAddress.allow(ownKey) || !loginsByName.allow(key)) return { error: t(TOO_MANY) };
  try {
    if (!await checkPassword(password, user?.password_hash ?? null) || !user || user.disabled) {
      return { error: t('Hibás felhasználónév vagy jelszó.') };
    }
  } catch (error) {
    if (error instanceof Busy) return { error: t(BUSY) };
    throw error;
  }
  loginsByNameAndAddress.clear(ownKey);
  loginsByName.clear(key);
  await startSession(user.id);
  redirect('/fajlok');
}

export async function signUp(_previous: Result, form: FormData): Promise<Result> {
  const t = await getT();
  if (!codesByAddress.allow(await clientAddress())) return { error: t(TOO_MANY) };
  const username = cleanUsername(text(form, 'username'));
  if (!username) return { error: t('A felhasználónév 3–32 karakter: betű, szám, pont, kötőjel vagy aláhúzás, betűvel vagy számmal kezdve.') };
  const password = secret(form, 'password');
  const problem = passwordProblem(password, username);
  if (problem) return { error: t(problem) };
  if (password !== secret(form, 'again')) return { error: t('A két jelszó nem egyezik.') };
  const typedEmail = text(form, 'email');
  const email = typedEmail ? cleanEmail(typedEmail) : null;
  if (typedEmail && !email) return { error: t('Ez az e-mail-cím hibás.') };

  let userId: number;
  try {
    userId = await register(text(form, 'code').slice(0, 100), username, password, email);
  } catch (error) {
    if (error instanceof BadCode) return { error: t('Ez a meghívókód nem érvényes, lejárt, vagy már felhasználták.') };
    if (error instanceof Busy) return { error: t(BUSY) };
    if (isDuplicate(error)) {
      return { error: t(error.constraint === 'users_email' ? 'Ez az e-mail-cím már foglalt.' : 'Ez a felhasználónév már foglalt.') };
    }
    throw error;
  }
  await startSession(userId);
  redirect('/fajlok');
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
  await sendMail(user.email, t('Home Server: új jelszó'), t(
    'Szia {name}!\n\nEzen a linken adhatsz meg új jelszót. Egyszer használható, és egy óráig érvényes:\n\n{link}\n\nHa nem te kérted, nincs teendőd, a jelszavad nem változott.',
    { name: user.username, link },
  ));
}

export async function forgot(_previous: Result, form: FormData): Promise<Result> {
  const t = await getT();
  const name = text(form, 'name').normalize('NFC').slice(0, 254);
  if (!name) return { error: t('Írd be a felhasználóneved vagy az e-mail-címed.') };
  if (!resetsByAddress.allow(await clientAddress())) return { error: t(TOO_MANY) };
  // A válasz után dolgozunk, így sem a szövege, sem az ideje nem árulja el, ki van regisztrálva.
  after(() => mailReset(name).catch((error: Error) => console.error('Jelszólink küldése:', error.message)));
  return { ok: t('Ha van ilyen fiók e-mail-címmel, hamarosan megérkezik a levél. Ha nem jön, kérj linket az admintól.') };
}

export async function choosePassword(_previous: Result, form: FormData): Promise<Result> {
  const t = await getT();
  if (!codesByAddress.allow(await clientAddress())) return { error: t(TOO_MANY) };
  const password = secret(form, 'password');
  const problem = passwordProblem(password);
  if (problem) return { error: t(problem) };
  if (password !== secret(form, 'again')) return { error: t('A két jelszó nem egyezik.') };
  try {
    if (!await resetPassword(text(form, 'token'), password)) {
      return { error: t('Ez a link már nem érvényes. Kérj újat.') };
    }
  } catch (error) {
    if (error instanceof Busy) return { error: t(BUSY) };
    throw error;
  }
  redirect('/belepes?uj=1');
}
