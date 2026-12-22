'use server';
import { revalidatePath } from 'next/cache';
import {
  changeAdmins, LastAdmin, replaceShares, RIGHTS, sharesOf, type ShareRow, type ShareSubject, type ShareTarget,
} from '@/lib/admin';
import { isBucketName, isObjectPath } from '@/lib/access';
import { hashToken, newInviteCode } from '@/lib/crypto';
import { isDuplicate, query } from '@/lib/db';
import type { Translate } from '@/lib/i18n';
import { getT } from '@/lib/look';
import { createResetLink } from '@/lib/resets';
import { text, type Result } from '@/lib/result';
import { requireAdmin } from '@/lib/session';
import { mailSettings, removeMail, saveMail, sendMail, setSiteUrl, siteUrl } from '@/lib/settings';
import { turnOff } from '@/lib/two-factor';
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
const missing = (t: Translate): Result => ({ error: t('This no longer exists. Reload the page.') });
const isForeignKey = (error: unknown) => (error as { code?: string } | null)?.code === FOREIGN_KEY;

// --- Shares --------------------------------------------------------------------

/** The browser can send anything, so the shape promised by the type is checked here. */
function checkTarget(value: unknown): ShareTarget | null {
  const target = value as Partial<Record<'kind' | 'bucket' | 'path' | 'hash', unknown>> | null;
  if (target?.kind === 'torrent') {
    return typeof target.hash === 'string' && /^[0-9a-f]{40,64}$/.test(target.hash)
      ? { kind: 'torrent', hash: target.hash } : null;
  }
  if (target?.kind !== 'file' || !isBucketName(target.bucket) || !isObjectPath(target.path)) return null;
  return { kind: 'file', bucket: target.bucket, path: target.path };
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
  if (!checked) return { error: t('This cannot be shared.') };
  return { data: await sharesOf(checked) };
}

export async function saveShares(target: ShareTarget, rows: ShareRow[]): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  const checked = checkTarget(target);
  const list = checkRows(rows);
  if (!checked || !list) return { error: t('This cannot be shared.') };
  try {
    await replaceShares(checked, list);
  } catch (error) {
    // The user or rank was deleted in the meantime, or another window saved too.
    if (isForeignKey(error) || isDuplicate(error)) {
      return { error: t('Something changed in the meantime. Open this window again.') };
    }
    throw error;
  }
  refresh();
  return { ok: t('Saved.') };
}

export async function removePublicLink(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  await query('DELETE FROM links WHERE id = $1', [idOf(form)]);
  refresh();
  return {};
}

export async function removeShare(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  await query('DELETE FROM shares WHERE id = $1', [idOf(form)]);
  refresh();
  return {};
}

// --- Users ---------------------------------------------------------------------

async function changeUser(t: Translate, work: Parameters<typeof changeAdmins>[0]): Promise<Result> {
  try {
    await changeAdmins(work);
  } catch (error) {
    if (error instanceof LastAdmin) return { error: t('This is the last active admin, so this is not possible now.') };
    if (isForeignKey(error)) return missing(t);
    throw error;
  }
  refresh();
  return { ok: t('Saved.') };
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
  if (value && !email) return { error: t('This is not a valid email address.') };
  try {
    await query('UPDATE users SET email = $2 WHERE id = $1', [idOf(form), email]);
    // Links sent to the old address must stop working.
    await query('DELETE FROM resets WHERE user_id = $1', [idOf(form)]);
  } catch (error) {
    if (isDuplicate(error)) return { error: t('This email address is already in use.') };
    throw error;
  }
  refresh();
  return { ok: t('Saved.') };
}

/** For someone who lost their phone and the recovery codes. */
export async function endUserTwoFactor(_previous: Result, form: FormData): Promise<Result> {
  const admin = await requireAdmin();
  const t = await getT();
  const id = idOf(form);
  if (!id) return missing(t);
  // For their own account the password and a code are needed too, on the account page.
  if (id === admin.id) return { error: t('You can turn off your own on the My account page.') };
  await turnOff(id);
  refresh();
  return { ok: t('Saved.') };
}

export async function makeResetLink(_previous: Result<string>, form: FormData): Promise<Result<string>> {
  await requireAdmin();
  const t = await getT();
  const id = idOf(form);
  const [user] = await query<{ disabled: boolean }>('SELECT disabled FROM users WHERE id = $1', [id]);
  if (!id || !user) return { error: t('This no longer exists. Reload the page.') };
  if (user.disabled) return { error: t('Enable the user first.') };
  return { data: await createResetLink(id) };
}

// --- Ranks ---------------------------------------------------------------------

export async function saveRank(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  const name = text(form, 'name');
  if (!name || name.length > 40) return { error: t('A rank name can be 1–40 characters.') };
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
    if (isDuplicate(error)) return { error: t('A rank with this name already exists.') };
    throw error;
  }
  refresh();
  return { ok: t('Saved.') };
}

export async function deleteRank(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  try {
    await query('DELETE FROM ranks WHERE id = $1 AND NOT admin', [idOf(form)]);
  } catch (error) {
    if (isForeignKey(error)) {
      return { error: t('This rank is in use. First give its users another rank and revoke its invites.') };
    }
    throw error;
  }
  refresh();
  return {};
}

// --- Invites -------------------------------------------------------------------

export type NewInvite = { code: string; link: string };

export async function createInvite(_previous: Result<NewInvite>, form: FormData): Promise<Result<NewInvite>> {
  await requireAdmin();
  const t = await getT();
  const note = text(form, 'note');
  const uses = whole(text(form, 'uses'), 1, MAX_USES);
  const days = whole(text(form, 'days'), 1, MAX_DAYS);
  if (note.length > 100) return { error: t('A note can be at most 100 characters.') };
  if (!uses) return { error: t('A code can be for 1–{max} people.', { max: MAX_USES }) };
  if (!days) return { error: t('A code can be valid for 1–{max} days.', { max: MAX_DAYS }) };

  const code = newInviteCode();
  try {
    await query(
      `INSERT INTO invites (code_hash, note, rank_id, max_uses, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(days => $5))`,
      [hashToken(code), note, idOf(form, 'rank') ?? 0, uses, days],
    );
  } catch (error) {
    if (isForeignKey(error)) return { error: t('This rank no longer exists. Reload the page.') };
    throw error;
  }
  refresh();
  return { data: { code, link: `${await siteUrl()}/register?code=${code}` } };
}

export async function revokeInvite(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  await query('DELETE FROM invites WHERE id = $1', [idOf(form)]);
  refresh();
  return {};
}

// --- Settings ------------------------------------------------------------------

export async function saveSiteUrl(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  const url = URL.parse(text(form, 'url'));
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    return { error: t('Enter a full address, for example https://home.example.com') };
  }
  await setSiteUrl(url.origin);
  refresh();
  return { ok: t('Saved.') };
}

export async function saveMailSettings(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const t = await getT();
  const host = text(form, 'host');
  const port = whole(text(form, 'port'), 1, 65535);
  const user = text(form, 'user');
  const from = cleanEmail(text(form, 'from'));
  // A space at the start or end of the password may matter, so it is kept.
  const password = form.get('password');
  if (!/^[a-z0-9.-]{1,253}$/i.test(host)) return { error: t('This is not a valid server name.') };
  if (!port) return { error: t('The port is a number between 1 and 65535.') };
  if (!from) return { error: t('The sender is not a valid email address.') };
  if (user.length > 200 || typeof password !== 'string' || password.length > 500) {
    return { error: t('The username or password is too long.') };
  }
  const previous = await mailSettings();
  // Do not send the previous server's password to another server.
  if (user && !password && (!previous?.sealedPassword || previous.host !== host || previous.user !== user)) {
    return { error: t('Enter the password too when you change the server or the username.') };
  }
  await saveMail({ host, port, user, from }, password);
  refresh();
  return { ok: t('Saved. Send a test email to make sure it works.') };
}

export async function sendTestMail(_previous: Result): Promise<Result> {
  const admin = await requireAdmin();
  const t = await getT();
  if (!admin.email) return { error: t('First set your own email address on the My account page.') };
  try {
    await sendMail(admin.email, t('Home Server test email'), t('Sending email works.'));
  } catch (error) {
    return { error: t('The email was not sent: {reason}', { reason: (error as Error).message }) };
  }
  return { ok: t('Sent to: {email}', { email: admin.email }) };
}

export async function removeMailSettings(_previous: Result): Promise<Result> {
  await requireAdmin();
  await removeMail();
  refresh();
  return {};
}
