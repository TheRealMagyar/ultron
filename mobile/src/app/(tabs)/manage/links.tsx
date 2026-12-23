import { router, Stack } from 'expo-router';
import { SkyList } from '@/components/sky-list';
import { Row } from '@/components/ui';
import { change, readLinks, useAttempt, type PublicLink, type SharedItem } from '@/lib/admin';
import { formatTime, useT } from '@/lib/i18n';
import { useLoad } from '@/lib/use-load';

type Item = { key: string; link?: PublicLink; share?: SharedItem };

export default function LinksScreen() {
  const t = useT();
  const loaded = useLoad('links', readLinks);
  const run = useAttempt(loaded.reload);
  const { data } = loaded;
  const items: Item[] | undefined = data && [
    ...data.links.map((link) => ({ key: `link ${link.id}`, link })),
    ...data.shares.map((share) => ({ key: `share ${share.id}`, share })),
  ];
  return (
    <>
      <Stack.Screen options={{ title: t('Links and sharing') }} />
      <SkyList<Item>
        load={loaded}
        items={items}
        keyOf={({ key }) => key}
        empty={t('Nothing is shared yet. You can share from the menu of a file, folder, bucket or torrent.')}
        renderItem={({ link, share }, edges) => {
          if (link) {
            return (
              <Row
                {...edges} icon="link" title={`${link.bucket}/${link.path}`} chevron
                note={`${t('Public link')} · ${link.expiresAt ? t('Works until {time}', { time: formatTime(link.expiresAt) }) : t('No limit')}`}
                onPress={() => router.push({ pathname: '/link', params: { bucket: link.bucket, path: link.path } })}
              />
            );
          }
          const { id, kind, bucket, path, subject } = share!;
          const name = kind === 'file' ? `${bucket}/${path}` : `Torrent ${path.slice(0, 8)}`;
          return (
            <Row
              {...edges} icon="share" title={name}
              note={[subject, [share!.download && t('Download'), share!.upload && t('Upload'), share!.delete && t('Delete')].filter(Boolean).join(', ') || t('Only viewing')].join(' · ')}
              onPress={() => run(() => change('removeShare', { id }), { title: t('Stop sharing?'), note: `${name}\n${subject}`, button: t('Stop sharing') })}
            />
          );
        }}
      />
    </>
  );
}
