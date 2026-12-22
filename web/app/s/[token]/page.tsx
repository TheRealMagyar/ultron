import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/icon';
import { record } from '@/lib/activity';
import { read } from '@/lib/files';
import { formatSize } from '@/lib/i18n';
import { publicFile, publicPage, publicPoster, viewLink } from '@/lib/links';
import { getLook, getT } from '@/lib/look';
import { isPdf, isText, mediaOf, viewableType } from '@/lib/media';
import { openLink, type PublicFile } from '@/lib/public-links';
import { siteUrl } from '@/lib/settings';

const TEXT_LIMIT = 200 * 1024;
// A bigger picture may not arrive in time for a preview, so its smaller copy is used.
const PREVIEW_LIMIT = 8 * 1024 ** 2;
const VIDEO_SIZE = { width: 1280, height: 720 };

type Props = { params: Promise<{ token: string }> };

function previewImage(token: string, file: PublicFile) {
  const media = mediaOf(file.name);
  const size = file.width && file.height ? { width: file.width, height: file.height } : null;
  if (media === 'image' && file.size <= PREVIEW_LIMIT) return { url: viewLink(publicFile(token, file.name)), ...size };
  if (file.hasPoster) return { url: publicPoster(token), ...size };
  if (media === 'video') return { url: '/share/video.png', ...VIDEO_SIZE };
  return { url: '/share/file.png', width: 512, height: 512 };
}

/** Discord and other chat apps build the embedded preview from these. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const file = await openLink(token);
  if (!file) return {};
  const base = new URL(await siteUrl());
  const media = mediaOf(file.name);
  // Next.js completes the picture addresses, but not those of the videos.
  const videoUrl = new URL(viewLink(publicFile(token, file.name)), base).href;
  const video = media === 'video' ? {
    url: videoUrl,
    ...(base.protocol === 'https:' && { secureUrl: videoUrl }),
    type: viewableType(file.name)!,
    width: file.width ?? VIDEO_SIZE.width,
    height: file.height ?? VIDEO_SIZE.height,
  } : null;
  const description = formatSize(file.size, 'en');
  const images = [previewImage(token, file)];
  return {
    metadataBase: base,
    title: file.name,
    description,
    openGraph: {
      title: file.name,
      description,
      siteName: 'Home Server',
      url: publicPage(token),
      images,
      ...(video ? { type: 'video.other', videos: [video] } : { type: 'website' }),
    },
    twitter: { card: media === 'image' || media === 'video' ? 'summary_large_image' : 'summary', title: file.name, description, images },
  };
}

async function readText(file: PublicFile) {
  if (!file.size) return '';
  const chunks: Buffer[] = [];
  for await (const chunk of await read(file.bucket, file.path, 0, Math.min(file.size, TEXT_LIMIT))) chunks.push(chunk);
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export default async function SharedFilePage({ params }: Props) {
  const { token } = await params;
  const file = await openLink(token);
  if (!file) notFound();
  await record('link.viewed', { target: `${file.bucket}/${file.path}` });
  const t = await getT();
  const { language } = await getLook();
  const media = mediaOf(file.name);
  const link = publicFile(token, file.name);
  const source = viewLink(link);

  return (
    <main className="shared">
      <section className="card">
        <header>
          <h1>{file.name}</h1>
          <small className="meta">{formatSize(file.size, language)}</small>
          {isPdf(file.name) && <a className="btn primary" href={source}><Icon name="file" />{t('Open')}</a>}
          <a className={isPdf(file.name) ? 'btn' : 'btn primary'} href={link}><Icon name="download" />{t('Download')}</a>
        </header>
        {media === 'image' && <img src={source} alt={file.name} />}
        {media === 'video' && <video src={source} poster={file.hasPoster ? publicPoster(token) : undefined} controls playsInline preload="metadata" />}
        {media === 'audio' && <audio src={source} controls preload="metadata" />}
        {isText(file.name) && <pre>{await readText(file)}</pre>}
        {isText(file.name) && file.size > TEXT_LIMIT && <p className="hint">{t('Only the beginning is shown. Download the file for the rest.')}</p>}
      </section>
    </main>
  );
}
