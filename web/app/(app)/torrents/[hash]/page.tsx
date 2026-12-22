import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FileName } from '@/components/file-name';
import { Icon } from '@/components/icon';
import { ShareButton } from '@/components/share-button';
import { torrentRights } from '@/lib/access';
import { formatSize } from '@/lib/i18n';
import { torrentFileLink } from '@/lib/links';
import { getLook, getT } from '@/lib/look';
import { mediaOf } from '@/lib/media';
import { accessOf, requireUser } from '@/lib/session';
import { listTorrents, torrentFiles, TorrentsUnavailable } from '@/lib/torrents';

async function load(access: Awaited<ReturnType<typeof accessOf>>, hash: string) {
  try {
    const torrent = (await listTorrents(access)).find((item) => item.hash === hash);
    return torrent ? { torrent, files: await torrentFiles(hash) } : 'missing';
  } catch (error) {
    if (error instanceof TorrentsUnavailable) return 'unavailable';
    throw error;
  }
}

export default async function TorrentPage({ params }: { params: Promise<{ hash: string }> }) {
  const access = await accessOf(await requireUser());
  const { hash } = await params;
  const rights = torrentRights(access, hash);
  if (!rights.see) notFound();
  const t = await getT();
  const { language } = await getLook();
  const found = await load(access, hash);
  if (found === 'missing') notFound();

  return (
    <div className="page">
      <header className="page-head">
        <h1>{found === 'unavailable' ? t('Torrents') : found.torrent.name}</h1>
        {access.rank.admin && found !== 'unavailable' && <ShareButton target={{ kind: 'torrent', hash }} title={found.torrent.name} />}
      </header>
      <nav className="crumbs" aria-label={t('Where you are')}><Link href="/torrents">{t('Torrents')}</Link></nav>
      {found === 'unavailable' && <p className="empty">{t('The torrent client is not available right now. Try again later.')}</p>}
      {found !== 'unavailable' && (
        <ul className="rows">
          {found.files.map((file) => {
            const link = file.ready && rights.download ? torrentFileLink(hash, file.index) : null;
            return (
              <li className="row" key={file.index}>
                <FileName name={file.name} link={link} media={mediaOf(file.name)} />
                <small className="meta">{formatSize(file.size, language)}</small>
                {!file.ready && <span className="badge">{t('Not finished yet')}</span>}
                <div className="row-actions">
                  {link && (
                    <a className="btn icon-only ghost" href={link} title={t('Download')} aria-label={t('Download: {name}', { name: file.name })}>
                      <Icon name="download" />
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
