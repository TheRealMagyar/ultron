'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { loadShares, saveShares } from '@/app/(app)/admin/actions';
import type { ShareSubject, ShareTarget } from '@/lib/admin';
import { Icon } from './icon';
import { useT } from './language';
import { PublicLink } from './public-link';

type Column = 'see' | 'download' | 'upload' | 'delete';

const LABELS: Record<Column, string> = {
  see: 'Can see', download: 'Download', upload: 'Upload', delete: 'Delete',
};

function columnsFor(target: ShareTarget): Column[] {
  if (target.kind === 'torrent') return ['see', 'download'];
  const isFolder = target.path === '' || target.path.endsWith('/');
  return isFolder ? ['see', 'download', 'upload', 'delete'] : ['see', 'download', 'delete'];
}

export function ShareButton({ target, title }: { target: ShareTarget; title: string }) {
  const t = useT();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [subjects, setSubjects] = useState<ShareSubject[] | null>(null);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const [opened, setOpened] = useState(false);
  const columns = columnsFor(target);

  const isFile = target.kind === 'file' && target.path !== '' && !target.path.endsWith('/');

  const failed = () => setError(t('The server cannot be reached. Try again.'));

  function open() {
    setSubjects(null);
    setError('');
    setOpened(true);
    dialog.current?.showModal();
    startTransition(async () => {
      try {
        const result = await loadShares(target);
        setSubjects(result.data ?? null);
        setError(result.error ?? '');
      } catch {
        failed();
      }
    });
  }

  function toggle(subject: ShareSubject, column: Column, checked: boolean) {
    setSubjects((list) => list?.map((item) => {
      if (item !== subject) return item;
      // What they cannot see they cannot use, and the other way round: every other right needs seeing too.
      if (column === 'see' && !checked) return { ...item, see: false, download: false, upload: false, delete: false };
      return { ...item, [column]: checked, see: true };
    }) ?? null);
  }

  function save() {
    if (!subjects) return;
    setError('');
    startTransition(async () => {
      try {
        const rows = subjects.map(({ kind, id, see, download, upload, delete: remove }) => (
          { kind, id, see, download, upload, delete: remove }
        ));
        const result = await saveShares(target, rows);
        if (result.error) {
          setError(result.error);
          return;
        }
        dialog.current?.close();
        router.refresh();
      } catch {
        failed();
      }
    });
  }

  function rowsOf(kind: ShareSubject['kind'], heading: string) {
    const list = subjects?.filter((subject) => subject.kind === kind) ?? [];
    if (!list.length) return null;
    return (
      <tbody>
        <tr><th colSpan={columns.length + 1} scope="colgroup">{heading}</th></tr>
        {list.map((subject) => (
          <tr key={subject.id}>
            <th scope="row">{subject.name}</th>
            {columns.map((column) => {
              const forbidden = !subject.allowed[column];
              return (
                <td key={column}>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      aria-label={`${subject.name}: ${t(LABELS[column])}`}
                      checked={subject[column]}
                      disabled={forbidden}
                      onChange={(event) => toggle(subject, column, event.target.checked)}
                    />
                    {forbidden && <span className="hint">{t('rank forbids it')}</span>}
                    {!forbidden && subject.inherited[column] && <span className="hint">{t('already has it')}</span>}
                  </label>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    );
  }

  return (
    <>
      <button type="button" className="btn ghost icon-only" title={t('Share')} aria-label={`${t('Share')}: ${title}`} onClick={open}>
        <Icon name="share" />
      </button>
      <dialog ref={dialog} className="card" onClose={() => setOpened(false)} aria-label={`${t('Share')}: ${title}`}>
        <h2>{t('Share')}: {title}</h2>
        {opened && isFile && <PublicLink bucket={target.bucket} path={target.path} />}
        {isFile && <h3>{t('People with an account')}</h3>}
        <p className="hint">
          {t('What you tick here can still be limited by the rank. “Already has it” comes from a parent folder or from the rank, and has to be removed there.')}
        </p>
        {subjects && (subjects.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('Who')}</th>
                  {columns.map((column) => <th scope="col" key={column}>{t(LABELS[column])}</th>)}
                </tr>
              </thead>
              {rowsOf('rank', t('Ranks'))}
              {rowsOf('user', t('Users'))}
            </table>
          </div>
        ) : <p className="empty">{t('There is nobody to share with yet. Create a rank or an invite.')}</p>)}
        {!subjects && !error && <p className="empty">{t('Loading…')}</p>}
        {error && <p className="message error" role="alert">{error}</p>}
        <div className="toolbar">
          <button type="button" className="btn primary" disabled={pending || !subjects} onClick={save}>{t('Save')}</button>
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>{t('Cancel')}</button>
        </div>
      </dialog>
    </>
  );
}
