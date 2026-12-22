import { ActionForm } from '@/components/action-form';
import { Icon } from '@/components/icon';
import { listShares } from '@/lib/admin';
import { formatDate } from '@/lib/i18n';
import { getLook, getT } from '@/lib/look';
import { listLinks } from '@/lib/public-links';
import { requireAdmin } from '@/lib/session';
import { listTorrents } from '@/lib/torrents';
import { removePublicLink, removeShare } from '../actions';

export default async function Page() {
  const admin = await requireAdmin();
  const t = await getT();
  const { language } = await getLook();
  const [shares, links] = await Promise.all([listShares(), listLinks()]);
  // A share can be revoked even when the torrent client is not running.
  const torrents = shares.some((share) => share.kind === 'torrent')
    ? await listTorrents({ rank: admin.rank, files: [], torrents: [] }).catch(() => [])
    : [];
  const names = new Map(torrents.map((torrent) => [torrent.hash, torrent.name]));

  return (
    <section className="page">
      <header className="page-head"><h1>{t('Shares')}</h1></header>
      <p className="hint">{t('To share something, use the share button on the Files and Torrents pages.')}</p>
      {shares.length + links.length === 0 ? <p className="empty">{t('Nothing is shared yet.')}</p> : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>{t('What')}</th><th>{t('Who')}</th><th>{t('Can do')}</th><th>{t('Expires')}</th><th /></tr>
            </thead>
            <tbody>
              {links.map((link) => (
                <tr key={`link-${link.id}`}>
                  <td><Icon name="file" /> {`${link.bucket}/${link.path}`}</td>
                  <td><Icon name="share" /> {t('Anyone with the link')}</td>
                  <td>{t('View')}</td>
                  <td>{link.expiresAt ? formatDate(link.expiresAt, language) : t('Never')}</td>
                  <td>
                    <ActionForm action={removePublicLink} submit={t('Revoke')} tone="danger" className="row-actions">
                      <input type="hidden" name="id" value={link.id} />
                    </ActionForm>
                  </td>
                </tr>
              ))}
              {shares.map((share) => (
                <tr key={share.id}>
                  <td>
                    <Icon name={share.kind === 'torrent' ? 'torrent' : share.path && !share.path.endsWith('/') ? 'file' : 'folder'} />{' '}
                    {share.kind === 'torrent' ? names.get(share.path) ?? share.path : `${share.bucket}/${share.path}`}
                  </td>
                  <td><Icon name={share.subjectKind} /> {share.subject}</td>
                  <td>
                    {[
                      t('Can see'),
                      share.download && t('Download'),
                      share.upload && t('Upload'),
                      share.delete && t('Delete'),
                    ].filter(Boolean).join(', ')}
                  </td>
                  <td>–</td>
                  <td>
                    <ActionForm action={removeShare} submit={t('Revoke')} tone="danger" className="row-actions">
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
