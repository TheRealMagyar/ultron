'use client';
import { useRef, useState, useTransition } from 'react';
import { deleteFile } from '@/app/(app)/fajlok/actions';
import { Icon } from './icon';
import { useT } from './language';

export function DeleteFile({ bucket, path, name }: { bucket: string; path: string; name: string }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();

  const confirm = () => start(async () => {
    const result = await deleteFile(bucket, path).catch(() => ({ error: t('A törlés nem sikerült.') }));
    if (result.error) setError(result.error);
    else dialog.current?.close();
  });

  return (
    <>
      <button
        type="button"
        className="btn icon-only ghost danger"
        title={t('Törlés')}
        aria-label={t('Törlés: {name}', { name })}
        onClick={() => { setError(''); dialog.current?.showModal(); }}
      >
        <Icon name="trash" />
      </button>
      <dialog ref={dialog} className="dialog">
        <h2>{t('Törlöd ezt a fájlt?')}</h2>
        <p>{t('„{name}” végleg törlődik a szerverről, mindenkinél.', { name })}</p>
        {error && <p className="message error" role="alert">{error}</p>}
        <div className="toolbar">
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>{t('Mégse')}</button>
          <button type="button" className="btn danger" disabled={pending} onClick={confirm}>{t('Törlés')}</button>
        </div>
      </dialog>
    </>
  );
}
