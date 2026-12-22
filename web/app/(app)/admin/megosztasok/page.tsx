import { ActionForm } from '@/components/action-form';
import { Icon } from '@/components/icon';
import { listShares } from '@/lib/admin';
import { getT } from '@/lib/look';
import { requireAdmin } from '@/lib/session';
import { listTorrents } from '@/lib/torrents';
import { removeShare } from '../actions';

export default async function Page() {
  const admin = await requireAdmin();
  const t = await getT();
  const shares = await listShares();
  // Ha a torrent kliens nem fut, a megosztás attól még visszavonható.
  const torrents = shares.some((share) => share.kind === 'torrent')
    ? await listTorrents({ rank: admin.rank, files: [], torrents: [] }).catch(() => [])
    : [];
  const names = new Map(torrents.map((torrent) => [torrent.hash, torrent.name]));

  return (
    <section className="page">
      <header className="page-head"><h1>{t('Megosztások')}</h1></header>
      <p className="hint">{t('Új megosztást a Fájlok és a Torrentek oldalon, a megosztás gombbal adhatsz.')}</p>
      {shares.length === 0 ? <p className="empty">{t('Még semmi sincs megosztva.')}</p> : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>{t('Mi')}</th><th>{t('Kinek')}</th><th>{t('Mit tehet')}</th><th /></tr>
            </thead>
            <tbody>
              {shares.map((share) => (
                <tr key={share.id}>
                  <td>
                    <Icon name={share.kind === 'torrent' ? 'torrent' : share.path && !share.path.endsWith('/') ? 'file' : 'folder'} />{' '}
                    {share.kind === 'torrent' ? names.get(share.path) ?? share.path : `${share.bucket}/${share.path}`}
                  </td>
                  <td><Icon name={share.subjectKind} /> {share.subject}</td>
                  <td>
                    {[
                      t('Látja'),
                      share.download && t('Letöltés'),
                      share.upload && t('Feltöltés'),
                      share.delete && t('Törlés'),
                    ].filter(Boolean).join(', ')}
                  </td>
                  <td>
                    <ActionForm action={removeShare} submit={t('Visszavonás')} tone="danger" className="row-actions">
                      <input type="hidden" name="id" value={share.id} />
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
