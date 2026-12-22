'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { loadShares, saveShares } from '@/app/(app)/admin/actions';
import type { ShareSubject, ShareTarget } from '@/lib/admin';
import { Icon } from './icon';
import { useT } from './language';

type Column = 'see' | 'download' | 'upload' | 'delete';

const LABELS: Record<Column, string> = {
  see: 'Látja', download: 'Letöltés', upload: 'Feltöltés', delete: 'Törlés',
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
  const columns = columnsFor(target);

  const failed = () => setError(t('Nem érhető el a szerver. Próbáld újra.'));

  function open() {
    setSubjects(null);
    setError('');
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
      // Amit nem lát, azzal semmit sem tehet, és fordítva: a többi joghoz látnia is kell.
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
                    {forbidden && <span className="hint">{t('a rang tiltja')}</span>}
                    {!forbidden && subject.inherited[column] && <span className="hint">{t('már megvan')}</span>}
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
      <button type="button" className="btn ghost icon-only" title={t('Megosztás')} aria-label={`${t('Megosztás')}: ${title}`} onClick={open}>
        <Icon name="share" />
      </button>
      <dialog ref={dialog} className="card" aria-label={`${t('Megosztás')}: ${title}`}>
        <h2>{t('Megosztás')}: {title}</h2>
        <p className="hint">
          {t('Ami itt be van pipálva, azt a rang jogai tovább szűkíthetik. A „már megvan” egy szülőmappából vagy a rangjától jön, azt ott lehet elvenni.')}
        </p>
        {subjects && (subjects.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('Kinek')}</th>
                  {columns.map((column) => <th scope="col" key={column}>{t(LABELS[column])}</th>)}
                </tr>
              </thead>
              {rowsOf('rank', t('Rangok'))}
              {rowsOf('user', t('Felhasználók'))}
            </table>
          </div>
        ) : <p className="empty">{t('Még nincs kinek megosztani. Hozz létre rangot vagy meghívót.')}</p>)}
        {!subjects && !error && <p className="empty">{t('Betöltés…')}</p>}
        {error && <p className="message error" role="alert">{error}</p>}
        <div className="toolbar">
          <button type="button" className="btn primary" disabled={pending || !subjects} onClick={save}>{t('Mentés')}</button>
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>{t('Mégse')}</button>
        </div>
      </dialog>
    </>
  );
}
