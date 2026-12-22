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
  return { title: (await getT())('Files') };
}

export default async function FilesPage({ searchParams }: Props) {
  const access = await accessOf(await requireUser());
  const values = await searchParams;
  const bucket = single(values.bucket);
  if (!bucket) return <Buckets access={access} />;

  const folder = single(values.folder);
  if ((folder && !folder.endsWith('/')) || hasDots(folder) || !canSee(access, bucket, folder)) notFound();
  const pages = Math.max(1, Math.min(1000, Math.trunc(Number(single(values.page))) || 1));
  return <Folder access={access} bucket={bucket} folder={folder} pages={pages} />;
}

async function Buckets({ access }: { access: Access }) {
  const t = await getT();
  const buckets = await listBuckets(access);
  return (
    <div className="page">
      <header className="page-head"><h1>{t('Files')}</h1></header>
      {buckets.length === 0 && (
        <p className="empty">
          {access.rank.admin
            ? t('No buckets yet. You can create one on the Files page of the desktop app.')
            : t('No files have been shared with you yet.')}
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
      <nav className="crumbs" aria-label={t('Where you are')}>
        <Link href="/files">{t('Files')}</Link>
        <Link href={folderLink(bucket)}>{bucket}</Link>
        {parts.map((part, index) => {
          const path = `${parts.slice(0, index + 1).join('/')}/`;
          return <Link key={path} href={folderLink(bucket, path)}>{part}</Link>;
        })}
      </nav>
      {rightsFor(access, bucket, folder).upload && <Upload bucket={bucket} folder={folder} />}
      {entries.length === 0 && <p className="empty">{t('This folder is empty.')}</p>}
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
                    <a className="btn icon-only ghost" href={link} title={t('Download')} aria-label={t('Download: {name}', { name: entry.name })}>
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
        <Link className="btn" scroll={false} href={`${folderLink(bucket, folder)}&page=${pages + 1}`}>
          {t('More ({count} left)', { count: entries.length - shown.length })}
        </Link>
      )}
    </div>
  );
}
