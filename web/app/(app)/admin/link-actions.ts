'use server';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { isBucketName, isObjectPath } from '@/lib/access';
import { record } from '@/lib/activity';
import { isLifetime, type Lifetime } from '@/lib/expiry';
import { getT } from '@/lib/look';
import { createLink, findLink, removeLink, setLifetime, type FoundLink, type Preview } from '@/lib/public-links';
import type { Result } from '@/lib/result';
import { requireAdmin } from '@/lib/session';
import { hasSiteUrl, setSiteUrl, siteUrl } from '@/lib/settings';
import type { LinkState } from '@/components/public-link';

const MAX_POSTER = 200 * 1024;
const MAX_SIDE = 20_000;
const JPEG = Buffer.from([0xff, 0xd8, 0xff]);

const isFile = (bucket: unknown, path: unknown): boolean => (
  isBucketName(bucket) && isObjectPath(path) && path !== '' && !path.endsWith('/')
);

/**
 * Until the admin sets an address, the first https address they use the site at becomes the site address.
 * It is only taken from an admin's own request, whose host cannot be chosen by a stranger.
 */
async function learnSiteUrl() {
  const values = await headers();
  const host = values.get('host') ?? '';
  if (values.get('x-forwarded-proto') !== 'https' || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host)) return;
  if (!await hasSiteUrl()) await setSiteUrl(`https://${host}`);
}

async function stateOf(link: FoundLink | null): Promise<Result<LinkState>> {
  const expiresAt = link?.expiresAt?.toISOString() ?? null;
  return { data: { url: link?.url ?? null, expiresAt, isPublic: (await siteUrl()).startsWith('https://') } };
}

export async function loadLink(bucket: string, path: string): Promise<Result<LinkState>> {
  await requireAdmin();
  if (!isFile(bucket, path)) return { error: (await getT())('This cannot be shared.') };
  await learnSiteUrl();
  return stateOf(await findLink(bucket, path));
}

async function readPreview(form: FormData): Promise<Preview | null> {
  const [width, height] = [Number(form.get('width')), Number(form.get('height'))];
  const file = form.get('poster');
  if (![width, height].every((side) => Number.isInteger(side) && side > 0 && side <= MAX_SIDE)) return null;
  if (!(file instanceof Blob) || file.size > MAX_POSTER) return null;
  const poster = Buffer.from(await file.arrayBuffer());
  return poster.subarray(0, 3).equals(JPEG) ? { width, height, poster } : null;
}

export async function makeLink(bucket: string, path: string, lifetime: Lifetime, form: FormData): Promise<Result<LinkState>> {
  const user = await requireAdmin();
  const t = await getT();
  if (!isFile(bucket, path) || !(form instanceof FormData)) return { error: t('This cannot be shared.') };
  if (!isLifetime(lifetime)) return { error: t('A link can work for at most 365 days, or without a limit.') };
  const link = await createLink(bucket, path, lifetime, await readPreview(form));
  if (!link) return { error: t('This file no longer exists.') };
  await record('link.created', { user, target: `${bucket}/${path}` });
  revalidatePath('/admin', 'layout');
  return stateOf(link);
}

export async function changeLifetime(bucket: string, path: string, lifetime: Lifetime): Promise<Result<LinkState>> {
  const user = await requireAdmin();
  const t = await getT();
  if (!isFile(bucket, path)) return { error: t('This cannot be shared.') };
  if (!isLifetime(lifetime)) return { error: t('A link can work for at most 365 days, or without a limit.') };
  const changed = await setLifetime(bucket, path, lifetime);
  if (changed) await record('link.changed', { user, target: `${bucket}/${path}` });
  revalidatePath('/admin', 'layout');
  const state = await stateOf(await findLink(bucket, path));
  return changed ? state : { ...state, error: t('This link has already expired. Create a new one.') };
}

export async function stopLink(bucket: string, path: string): Promise<Result<LinkState>> {
  const user = await requireAdmin();
  if (!isFile(bucket, path)) return { error: (await getT())('This cannot be shared.') };
  await removeLink(bucket, path);
  await record('link.removed', { user, target: `${bucket}/${path}` });
  revalidatePath('/admin', 'layout');
  return stateOf(null);
}
