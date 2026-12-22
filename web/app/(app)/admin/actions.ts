'use server';
import { revalidatePath } from 'next/cache';
import {
  changeAdmins, LastAdmin, replaceShares, RIGHTS, sharesOf, type ShareRow, type ShareSubject, type ShareTarget,
} from '@/lib/admin';
import { hashToken, newInviteCode } from '@/lib/crypto';
import { isDuplicate, query } from '@/lib/db';
import type { Translate } from '@/lib/i18n';
import { getT } from '@/lib/look';
import { createResetLink } from '@/lib/resets';
import { text, type Result } from '@/lib/result';
import { requireAdmin } from '@/lib/session';
import { mailSettings, removeMail, saveMail, sendMail, setSiteUrl, siteUrl } from '@/lib/settings';
import { cleanEmail } from '@/lib/validate';

const MAX_USES = 100;
const MAX_DAYS = 90;
const FOREIGN_KEY = '23503';

function whole(value: string, min: number, max: number): number | null {
  const number = Number(value);
  return /^\d+$/.test(value) && number >= min && number <= max ? number : null;
}

const idOf = (form: FormData, name = 'id') => whole(text(form, name), 1, 2 ** 31 - 1);
const refresh = () => revalidatePath('/admin', 'layout');
const missing = (t: Translate): Result => ({ error: t('Ez már nem létezik. Töltsd újra az oldalt.') });
const isForeignKey = (error: unknown) => (error as { code?: string } | null)?.code === FOREIGN_KEY;

// --- Megosztások ---------------------------------------------------------------

/** A böngészőből bármi érkezhet, ezért a típusban ígért alakot itt ellenőrizzük. */
function checkTarget(value: unknown): ShareTarget | null {
  const target = value as Partial<Record<'kind' | 'bucket' | 'path' | 'hash', unknown>> | null;
  if (target?.kind === 'torrent') {
    return typeof target.hash === 'string' && /^[0-9a-f]{40,64}$/.test(target.hash)
      ? { kind: 'torrent', hash: target.hash } : null;
  }
  if (target?.kind !== 'file' || typeof target.bucket !== 'string' || typeof target.path !== 'string') return null;
  const valid = /^[a-z0-9][a-z0-9.-]{1,62}$/.test(target.bucket)
    && target.path.length <= 1024 && !target.path.includes('\0');
  return valid ? { kind: 'file', bucket: target.bucket, path: target.path } : null;
}

function checkRows(value: unknown): ShareRow[] | null {
  if (!Array.isArray(value) || value.length > 1000) return null;
  const rows: ShareRow[] = [];
  for (const row of value as Partial<ShareRow>[]) {
    if ((row?.kind !== 'rank' && row?.kind !== 'user') || !Number.isInteger(row.id)) return null;
    rows.push({
      kind: row.kind,
      id: row.id!,
      see: row.see === true,
      download: row.download === true,
      upload: row.upload === true,
      delete: row.delete === true,
    });
  }
  return rows;
}

export async function loadShares(target: ShareTarget): Promise<Result<ShareSubject[]>> {
  await requireAdmin();
  const t = await getT();
  const checked = checkTarget(target);
  if (!checked) return { error: t('Ez nem osztható meg.') };
  return { data: await sharesOf(checked) };
}

export async function saveShares(target: ShareTarget, rows: ShareRow[]): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  const checked = checkTarget(target);
  const list = checkRows(rows);
  if (!checked || !list) return { error: t('Ez nem osztható meg.') };
  try {
    await replaceShares(checked, list);
  } catch (error) {
    // Közben törölték a felhasználót vagy a rangot, vagy másik ablakból is mentettek.
    if (isForeignKey(error) || isDuplicate(error)) {
      return { error: t('Közben megváltozott valami. Nyisd meg újra ezt az ablakot.') };
    }
    throw error;
  }
  refresh();
  return { ok: t('Mentve.') };
}

export async function removeShare(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  await query('DELETE FROM shares WHERE id = $1', [idOf(form)]);
  refresh();
  return {};
}

// --- Felhasználók --------------------------------------------------------------

async function changeUser(t: Translate, work: Parameters<typeof changeAdmins>[0]): Promise<Result> {
  try {
    await changeAdmins(work);
  } catch (error) {
    if (error instanceof LastAdmin) return { error: t('Ő az utolsó működő admin, ezért ez most nem lehet.') };
    if (isForeignKey(error)) return missing(t);
    throw error;
  }
  refresh();
  return { ok: t('Mentve.') };
}

export async function setUserRank(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  const id = idOf(form);
  const rank = idOf(form, 'rank');
  if (!id || !rank) return missing(t);
  return changeUser(t, (client) => client.query('UPDATE users SET rank_id = $2 WHERE id = $1', [id, rank]));
}

export async function setUserDisabled(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  const id = idOf(form);
  if (!id) return missing(t);
  const disabled = text(form, 'disabled') === 'true';
  return changeUser(t, async (client) => {
    await client.query('UPDATE users SET disabled = $2 WHERE id = $1', [id, disabled]);
    if (disabled) {
      await client.query('DELETE FROM sessions WHERE user_id = $1', [id]);
      await client.query('DELETE FROM resets WHERE user_id = $1', [id]);
    }
  });
}

export async function deleteUser(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  const id = idOf(form);
  if (!id) return missing(t);
  return changeUser(t, (client) => client.query('DELETE FROM users WHERE id = $1', [id]));
}

export async function setUserEmail(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  const value = text(form, 'email');
  const email = value ? cleanEmail(value) : null;
  if (value && !email) return { error: t('Ez nem érvényes e-mail-cím.') };
  try {
    await query('UPDATE users SET email = $2 WHERE id = $1', [idOf(form), email]);
    // A régi címre küldött linkek ne működjenek tovább.
    await query('DELETE FROM resets WHERE user_id = $1', [idOf(form)]);
  } catch (error) {
    if (isDuplicate(error)) return { error: t('Ezt az e-mail-címet már más használja.') };
    throw error;
  }
  refresh();
  return { ok: t('Mentve.') };
}

export async function makeResetLink(_previous: Result<string>, form: FormData): Promise<Result<string>> {
  await requireAdmin();
  const t = await getT();
  const id = idOf(form);
  const [user] = await query<{ disabled: boolean }>('SELECT disabled FROM users WHERE id = $1', [id]);
  if (!id || !user) return { error: t('Ez már nem létezik. Töltsd újra az oldalt.') };
  if (user.disabled) return { error: t('Előbb engedélyezd a felhasználót.') };
  return { data: await createResetLink(id) };
}

// --- Rangok --------------------------------------------------------------------

export async function saveRank(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  const name = text(form, 'name');
  if (!name || name.length > 40) return { error: t('A rang neve 1–40 karakter lehet.') };
  const rights = [...RIGHTS, 'torrents'].map((right) => form.get(right) === 'on');
  try {
    if (form.has('id')) {
      const changed = await query(
        `UPDATE ranks SET name = $2, download = $3, upload = $4, delete = $5, torrents = $6
         WHERE id = $1 AND NOT admin RETURNING id`,
        [idOf(form), name, ...rights],
      );
      if (!changed.length) return missing(t);
    } else {
      await query('INSERT INTO ranks (name, download, upload, delete, torrents) VALUES ($1, $2, $3, $4, $5)', [
        name, ...rights,
      ]);
    }
  } catch (error) {
    if (isDuplicate(error)) return { error: t('Már van ilyen nevű rang.') };
    throw error;
  }
  refresh();
  return { ok: t('Mentve.') };
}

export async function deleteRank(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  try {
    await query('DELETE FROM ranks WHERE id = $1 AND NOT admin', [idOf(form)]);
  } catch (error) {
    if (isForeignKey(error)) {
      return { error: t('Ez a rang használatban van. Előbb adj más rangot a felhasználóinak, és vond vissza a meghívóit.') };
    }
    throw error;
  }
  refresh();
  return {};
}

// --- Meghívók ------------------------------------------------------------------

export type NewInvite = { code: string; link: string };

export async function createInvite(_previous: Result<NewInvite>, form: FormData): Promise<Result<NewInvite>> {
  await requireAdmin();
  const t = await getT();
  const note = text(form, 'note');
  const uses = whole(text(form, 'uses'), 1, MAX_USES);
  const days = whole(text(form, 'days'), 1, MAX_DAYS);
  if (note.length > 100) return { error: t('A megjegyzés legfeljebb 100 karakter lehet.') };
  if (!uses) return { error: t('Egy kód 1–{max} emberhez adható.', { max: MAX_USES }) };
  if (!days) return { error: t('Egy kód 1–{max} napig lehet érvényes.', { max: MAX_DAYS }) };

  const code = newInviteCode();
  try {
    await query(
      `INSERT INTO invites (code_hash, note, rank_id, max_uses, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(days => $5))`,
      [hashToken(code), note, idOf(form, 'rank') ?? 0, uses, days],
    );
  } catch (error) {
    if (isForeignKey(error)) return { error: t('Ez a rang már nem létezik. Töltsd újra az oldalt.') };
    throw error;
  }
  refresh();
  return { data: { code, link: `${await siteUrl()}/regisztracio?kod=${code}` } };
}

export async function revokeInvite(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  await query('DELETE FROM invites WHERE id = $1', [idOf(form)]);
  refresh();
  return {};
}

// --- Beállítások ---------------------------------------------------------------

export async function saveSiteUrl(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  const url = URL.parse(text(form, 'url'));
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    return { error: t('Teljes cím kell, például https://otthon.pelda.hu') };
  }
  await setSiteUrl(url.origin);
  refresh();
  return { ok: t('Mentve.') };
}

export async function saveMailSettings(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  const host = text(form, 'host');
  const port = whole(text(form, 'port'), 1, 65535);
  const user = text(form, 'user');
  const from = cleanEmail(text(form, 'from'));
  // A jelszó elején vagy végén a szóköz is számíthat, ezért nem vágjuk le.
  const password = form.get('password');
  if (!/^[a-z0-9.-]{1,253}$/i.test(host)) return { error: t('Ez nem érvényes kiszolgálónév.') };
  if (!port) return { error: t('A port 1 és 65535 közötti szám.') };
  if (!from) return { error: t('A feladó nem érvényes e-mail-cím.') };
  if (user.length > 200 || typeof password !== 'string' || password.length > 500) {
    return { error: t('Túl hosszú a felhasználónév vagy a jelszó.') };
  }
  const previous = await mailSettings();
  // Más kiszolgálónak ne küldjük el a korábbihoz tartozó jelszót.
  if (user && !password && (!previous?.sealedPassword || previous.host !== host || previous.user !== user)) {
    return { error: t('Új kiszolgálóhoz vagy felhasználóhoz a jelszót is add meg.') };
  }
  await saveMail({ host, port, user, from }, password);
  refresh();
  return { ok: t('Mentve. Küldj egy próbalevelet, hogy biztosan működik-e.') };
}

export async function sendTestMail(_previous: Result): Promise<Result> {
  const admin = await requireAdmin();
  const t = await getT();
  if (!admin.email) return { error: t('Előbb add meg a saját e-mail-címedet a Fiókom oldalon.') };
  try {
    await sendMail(admin.email, t('Home Server próbalevél'), t('Működik az e-mail-küldés.'));
  } catch (error) {
    return { error: t('A levél nem ment el: {reason}', { reason: (error as Error).message }) };
  }
  return { ok: t('Elküldve ide: {email}', { email: admin.email }) };
}

export async function removeMailSettings(_previous: Result): Promise<Result> {
  await requireAdmin();
  await removeMail();
  refresh();
  return {};
}
