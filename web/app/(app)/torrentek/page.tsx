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
  return { title: (await getT())('Torrentek') };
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
      <header className="page-head"><h1>{t('Torrentek')}</h1></header>
      {!torrents && <p className="empty">{t('A torrent kliens most nem érhető el. Próbáld újra később.')}</p>}
      {torrents?.length === 0 && (
        <p className="empty">
          {!access.rank.admin && t('Még nem osztottak meg veled torrentet.')}
          {access.rank.admin && (torrentsInstalled()
            ? t('Még nincs torrent. Az asztali alkalmazás Torrentek oldalán adhatsz hozzá.')
            : t('A torrent kliens nincs telepítve a szerveren.'))}
        </p>
      )}
      {torrents && torrents.length > 0 && (
        <ul className="rows">
          {torrents.map((torrent) => (
            <li className="row" key={torrent.hash}>
              <Link className="row-main" href={torrentLink(torrent.hash)}><Icon name="torrent" /><span>{torrent.name}</span></Link>
              <small className="meta">{formatSize(torrent.size, language)}</small>
              {torrent.progress < 1 && <span className="badge">{t('Letöltés alatt: {percent}', { percent: percent(torrent.progress) })}</span>}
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
