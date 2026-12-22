import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DeleteFile } from '@/components/delete-file';
import { FileName } from '@/components/file-name';
import { Icon } from '@/components/icon';
import { ShareButton } from '@/components/share-button';
import { Upload } from '@/components/upload';
import { canSee, hasDots, rightsFor, type Access } from '@/lib/access';
import { isMissing, listBuckets, listFolder } from '@/lib/files';
import { formatDate, formatSize } from '@/lib/i18n';
import { fileLink, folderLink } from '@/lib/links';
import { getLook, getT } from '@/lib/look';
import { mediaOf } from '@/lib/media';
import { accessOf, requireUser } from '@/lib/session';

const PAGE_SIZE = 500;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const single = (value: string | string[] | undefined) => (typeof value === 'string' ? value : '');

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())('Fájlok') };
}

export default async function FilesPage({ searchParams }: Props) {
  const access = await accessOf(await requireUser());
  const values = await searchParams;
  const bucket = single(values.tarolo);
  if (!bucket) return <Buckets access={access} />;

  const folder = single(values.mappa);
  if ((folder && !folder.endsWith('/')) || hasDots(folder) || !canSee(access, bucket, folder)) notFound();
  const pages = Math.max(1, Math.min(1000, Math.trunc(Number(single(values.oldal))) || 1));
  return <Folder access={access} bucket={bucket} folder={folder} pages={pages} />;
}

async function Buckets({ access }: { access: Access }) {
  const t = await getT();
  const buckets = await listBuckets(access);
  return (
    <div className="page">
      <header className="page-head"><h1>{t('Fájlok')}</h1></header>
      {buckets.length === 0 && (
        <p className="empty">
          {access.rank.admin
            ? t('Még nincs tároló. Az asztali alkalmazás Fájlok oldalán hozhatsz létre egyet.')
            : t('Még nem osztottak meg veled fájlokat.')}
        </p>
      )}
      {buckets.length > 0 && (
        <ul className="rows">
          {buckets.map((name) => (
            <li className="row" key={name}>
              <Link className="row-main" href={folderLink(name)}><Icon name="storage" /><span>{name}</span></Link>
              <div className="row-actions">
                {access.rank.admin && <ShareButton target={{ kind: 'file', bucket: name, path: '' }} title={name} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function Folder({ access, bucket, folder, pages }: { access: Access; bucket: string; folder: string; pages: number }) {
  const t = await getT();
  const { language } = await getLook();
  const entries = await listFolder(access, bucket, folder).catch((error) => {
    if (isMissing(error)) notFound();
    throw error;
  });
  const shown = entries.slice(0, pages * PAGE_SIZE);
  const parts = folder.split('/').slice(0, -1);
  const { admin } = access.rank;

  return (
    <div className="page">
      <header className="page-head">
        <h1>{parts.at(-1) ?? bucket}</h1>
        {admin && (
          <ShareButton target={{ kind: 'file', bucket, path: folder }} title={parts.at(-1) ?? bucket} />
        )}
      </header>
      <nav className="crumbs" aria-label={t('Hol vagy')}>
        <Link href="/fajlok">{t('Fájlok')}</Link>
        <Link href={folderLink(bucket)}>{bucket}</Link>
        {parts.map((part, index) => {
          const path = `${parts.slice(0, index + 1).join('/')}/`;
          return <Link key={path} href={folderLink(bucket, path)}>{part}</Link>;
        })}
      </nav>
      {rightsFor(access, bucket, folder).upload && <Upload bucket={bucket} folder={folder} />}
      {entries.length === 0 && <p className="empty">{t('Ez a mappa üres.')}</p>}
      {shown.length > 0 && (
        <ul className="rows">
          {shown.map((entry) => {
            const isFolder = entry.type === 'folder';
            const link = fileLink(bucket, entry.path);
            return (
              <li className="row" key={entry.path}>
                {isFolder
                  ? <Link className="row-main" href={folderLink(bucket, entry.path)}><Icon name="folder" /><span>{entry.name}</span></Link>
                  : <FileName name={entry.name} link={entry.rights.download ? link : null} media={mediaOf(entry.name)} />}
                {!isFolder && (
                  <small className="meta">
                    {formatSize(entry.size, language)}
                    {entry.modified && ` · ${formatDate(entry.modified, language)}`}
                  </small>
                )}
                <div className="row-actions">
                  {admin && <ShareButton target={{ kind: 'file', bucket, path: entry.path }} title={entry.name} />}
                  {!isFolder && entry.rights.download && (
                    <a className="btn icon-only ghost" href={link} title={t('Letöltés')} aria-label={t('Letöltés: {name}', { name: entry.name })}>
                      <Icon name="download" />
                    </a>
                  )}
                  {!isFolder && entry.rights.delete && <DeleteFile bucket={bucket} path={entry.path} name={entry.name} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {shown.length < entries.length && (
        <Link className="btn" scroll={false} href={`${folderLink(bucket, folder)}&oldal=${pages + 1}`}>
          {t('Több ({count} van még)', { count: entries.length - shown.length })}
        </Link>
      )}
    </div>
  );
}
