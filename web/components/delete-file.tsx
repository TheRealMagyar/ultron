'use client';
import { useRef, useState, useTransition } from 'react';
import { deleteFile } from '@/app/(app)/files/actions';
import { Icon } from './icon';
import { useT } from './language';

export function DeleteFile({ bucket, path, name }: { bucket: string; path: string; name: string }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();

  const confirm = () => start(async () => {
    const result = await deleteFile(bucket, path).catch(() => ({ error: t('The file could not be deleted.') }));
    if (result.error) setError(result.error);
    else dialog.current?.close();
  });

  return (
    <>
      <button
        type="button"
        className="btn icon-only ghost danger"
        title={t('Delete')}
        aria-label={t('Delete: {name}', { name })}
        onClick={() => { setError(''); dialog.current?.showModal(); }}
      >
        <Icon name="trash" />
      </button>
      <dialog ref={dialog} className="dialog">
        <h2>{t('Delete this file?')}</h2>
        <p>{t('“{name}” will be permanently deleted from the server, for everyone.', { name })}</p>
        {error && <p className="message error" role="alert">{error}</p>}
        <div className="toolbar">
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>{t('Cancel')}</button>
          <button type="button" className="btn danger" disabled={pending} onClick={confirm}>{t('Delete')}</button>
        </div>
      </dialog>
    </>
  );
}
