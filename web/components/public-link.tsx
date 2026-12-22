'use client';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { changeLifetime, loadLink, makeLink, stopLink } from '@/app/(app)/admin/link-actions';
import { formatDate } from '@/lib/i18n';
import { fileLink, viewLink } from '@/lib/links';
import { mediaOf } from '@/lib/media';
import type { Result } from '@/lib/result';
import { CopyButton } from './copy-button';
import { useLanguage, useT } from './language';
import { DEFAULT_CHOICE, LifetimeField, lifetimeOf } from './lifetime-field';
import { capturePreview } from './preview';

/** url: null if there is no link, empty if the link was made in the desktop app, which alone can show it. */
export type LinkState = { url: string | null; expiresAt: string | null; isPublic: boolean };

/** The part of the share window that lets anyone view the file, without an account. */
export function PublicLink({ bucket, path }: { bucket: string; path: string }) {
  const t = useT();
  const language = useLanguage();
  const router = useRouter();
  const [link, setLink] = useState<LinkState | null>(null);
  const [choice, setChoice] = useState(DEFAULT_CHOICE);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  function run(work: () => Promise<Result<LinkState>>) {
    setError('');
    startTransition(async () => {
      try {
        const result = await work();
        if (result.data) setLink(result.data);
        setError(result.error ?? '');
      } catch {
        setError(t('The server cannot be reached. Try again.'));
      }
    });
  }

  useEffect(() => run(() => loadLink(bucket, path)), [bucket, path]);

  /** Runs the work with the chosen time, or says why it cannot be used. */
  function withLifetime(work: (lifetime: number | null) => Promise<Result<LinkState>>) {
    const lifetime = lifetimeOf(choice);
    if (lifetime === undefined) setError(t('A link can work for at most 365 days, or without a limit.'));
    else run(() => work(lifetime));
  }

  const create = () => withLifetime(async (lifetime) => {
    const form = new FormData();
    const preview = await capturePreview(viewLink(fileLink(bucket, path)), mediaOf(path));
    if (preview) {
      form.set('width', String(preview.width));
      form.set('height', String(preview.height));
      form.set('poster', preview.poster);
    }
    const result = await makeLink(bucket, path, lifetime, form);
    router.refresh();
    return result;
  });
  const change = () => withLifetime(async (lifetime) => {
    const result = await changeLifetime(bucket, path, lifetime);
    router.refresh();
    return result;
  });
  const stop = () => run(async () => {
    const result = await stopLink(bucket, path);
    router.refresh();
    return result;
  });

  return (
    <section className="public-link">
      <h3>{t('Anyone with the link')}</h3>
      <p className="hint">{t('They can view and download this file without an account, but cannot change or delete it.')}</p>
      {link?.url && (
        <>
          <p className="once"><code>{link.url}</code><CopyButton text={link.url} /></p>
          {!link.isPublic && (
            <p className="hint">{t('This link works only on your home network. Set the public https address on the Settings page to share it with others.')}</p>
          )}
        </>
      )}
      {link?.url === '' && <p className="hint">{t('This file has a link made in the desktop app. You can copy it there.')}</p>}
      {link && link.url !== null && (
        <>
          <p>{link.expiresAt
            ? t('Expires: {date}. After that nobody can open it.', { date: formatDate(link.expiresAt, language) })
            : t('This link does not expire.')}</p>
          <div className="lifetime">
            <LifetimeField value={choice} onChange={setChoice} />
            <button type="button" className="btn" disabled={pending} onClick={change}>{t('Change expiry')}</button>
          </div>
          <button type="button" className="btn danger" disabled={pending} onClick={stop}>{t('Turn off link')}</button>
        </>
      )}
      {link?.url === null && (
        <div className="lifetime">
          <LifetimeField value={choice} onChange={setChoice} />
          <button type="button" className="btn" disabled={pending} onClick={create}>{t(pending ? 'Creating link…' : 'Create link')}</button>
        </div>
      )}
      {error && <p className="message error" role="alert">{error}</p>}
    </section>
  );
}
