'use client';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { loadLink, makeLink, stopLink } from '@/app/(app)/admin/link-actions';
import { fileLink, viewLink } from '@/lib/links';
import { mediaOf } from '@/lib/media';
import type { Result } from '@/lib/result';
import { CopyButton } from './copy-button';
import { useT } from './language';
import { capturePreview } from './preview';

/** url: null if there is no link, empty if the link was made in the desktop app, which alone can show it. */
export type LinkState = { url: string | null; isPublic: boolean };

/** The part of the share window that lets anyone view the file, without an account. */
export function PublicLink({ bucket, path }: { bucket: string; path: string }) {
  const t = useT();
  const router = useRouter();
  const [link, setLink] = useState<LinkState | null>(null);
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

  const create = () => run(async () => {
    const form = new FormData();
    const preview = await capturePreview(viewLink(fileLink(bucket, path)), mediaOf(path));
    if (preview) {
      form.set('width', String(preview.width));
      form.set('height', String(preview.height));
      form.set('poster', preview.poster);
    }
    const result = await makeLink(bucket, path, form);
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
          <button type="button" className="btn danger" disabled={pending} onClick={stop}>{t('Turn off link')}</button>
        </>
      )}
      {link?.url === '' && (
        <>
          <p className="hint">{t('This file has a link made in the desktop app. You can copy it there.')}</p>
          <button type="button" className="btn danger" disabled={pending} onClick={stop}>{t('Turn off link')}</button>
        </>
      )}
      {link?.url === null && (
        <button type="button" className="btn" disabled={pending} onClick={create}>{t(pending ? 'Creating link…' : 'Create link')}</button>
      )}
      {error && <p className="message error" role="alert">{error}</p>}
    </section>
  );
}
