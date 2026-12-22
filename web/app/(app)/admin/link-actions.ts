'use server';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { isBucketName, isObjectPath } from '@/lib/access';
import { getT } from '@/lib/look';
import { createLink, findLink, removeLink, type Preview } from '@/lib/public-links';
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

async function stateOf(url: string | null): Promise<Result<LinkState>> {
  return { data: { url, isPublic: (await siteUrl()).startsWith('https://') } };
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

export async function makeLink(bucket: string, path: string, form: FormData): Promise<Result<LinkState>> {
  await requireAdmin();
  const t = await getT();
  if (!isFile(bucket, path) || !(form instanceof FormData)) return { error: t('This cannot be shared.') };
  const url = await createLink(bucket, path, await readPreview(form));
  if (!url) return { error: t('This file no longer exists.') };
  revalidatePath('/admin', 'layout');
  return stateOf(url);
}

export async function stopLink(bucket: string, path: string): Promise<Result<LinkState>> {
  await requireAdmin();
  if (!isFile(bucket, path)) return { error: (await getT())('This cannot be shared.') };
  await removeLink(bucket, path);
  revalidatePath('/admin', 'layout');
  return stateOf(null);
}
