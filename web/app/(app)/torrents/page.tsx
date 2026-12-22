import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/icon';
import { ShareButton } from '@/components/share-button';
import { formatSize, locale } from '@/lib/i18n';
import { torrentLink } from '@/lib/links';
import { getLook, getT } from '@/lib/look';
import { accessOf, requireUser } from '@/lib/session';
import { listTorrents, torrentsInstalled, TorrentsUnavailable } from '@/lib/torrents';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())('Torrents') };
}

export default async function TorrentsPage() {
  const access = await accessOf(await requireUser());
  const t = await getT();
  const { language } = await getLook();
  const torrents = torrentsInstalled()
    ? await listTorrents(access).catch((error) => {
      if (error instanceof TorrentsUnavailable) return null;
      throw error;
    })
    : [];
  const percent = (value: number) => value.toLocaleString(locale(language), { style: 'percent', maximumFractionDigits: 0 });

  return (
    <div className="page">
      <header className="page-head"><h1>{t('Torrents')}</h1></header>
      {!torrents && <p className="empty">{t('The torrent client is not available right now. Try again later.')}</p>}
      {torrents?.length === 0 && (
        <p className="empty">
          {!access.rank.admin && t('No torrents have been shared with you yet.')}
          {access.rank.admin && (torrentsInstalled()
            ? t('No torrents yet. You can add one on the Torrents page of the desktop app.')
            : t('The torrent client is not installed on the server.'))}
        </p>
      )}
      {torrents && torrents.length > 0 && (
        <ul className="rows">
          {torrents.map((torrent) => (
            <li className="row" key={torrent.hash}>
              <Link className="row-main" href={torrentLink(torrent.hash)}><Icon name="torrent" /><span>{torrent.name}</span></Link>
              <small className="meta">{formatSize(torrent.size, language)}</small>
              {torrent.progress < 1 && <span className="badge">{t('Downloading: {percent}', { percent: percent(torrent.progress) })}</span>}
              <div className="row-actions">
                {access.rank.admin && <ShareButton target={{ kind: 'torrent', hash: torrent.hash }} title={torrent.name} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
