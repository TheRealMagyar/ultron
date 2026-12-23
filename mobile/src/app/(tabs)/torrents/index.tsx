import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { FlatList, RefreshControl } from 'react-native';
import { Ask } from '@/components/ask';
import { Menu } from '@/components/menu';
import { Sky, Title, TITLE_HEIGHT } from '@/components/sky';
import { IconButton, ListMessage, Row, ROW_HEIGHT } from '@/components/ui';
import { useAttempt } from '@/lib/admin';
import { addTorrent, ApiError, changeTorrent, listTorrents, type Torrent } from '@/lib/api';
import { countOf, formatSize, useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useLoad } from '@/lib/use-load';

const REFRESH_MS = 10_000;
const MAX_FILE = 10 * 1024 ** 2;

async function addFile() {
  // Android does not know the type of .torrent files everywhere, so every file can be picked.
  const { assets } = await getDocumentAsync();
  if (!assets?.[0]) return;
  const file = new File(assets[0].uri);
  if (file.size > MAX_FILE) throw new ApiError('torrent');
  await addTorrent(await file.bytes());
}

export default function TorrentsScreen() {
  const t = useT();
  const colors = useColors();
  const session = useSession();
  // It asks again only while something is downloading on the server.
  const { data, error, pulling, pull, reload } = useLoad('torrents', listTorrents, ({ torrents }) => (
    torrents.some(({ progress, isStopped }) => progress < 1 && !isStopped) ? REFRESH_MS : null
  ));
  const run = useAttempt(reload);
  const isAdmin = session?.user.admin ?? false;
  const [chosen, setChosen] = useState<Torrent | null>(null);
  const [adding, setAdding] = useState<'menu' | 'magnet' | null>(null);
  // iOS shows nothing over a menu that is still closing.
  const act = (work: (torrent: Torrent) => void) => () => {
    setChosen(null);
    setTimeout(() => work(chosen!), 400);
  };
  const add = (work: () => void) => () => {
    setAdding(null);
    setTimeout(work, 400);
  };
  const noteOf = ({ size, progress, isStopped, downloadSpeed = 0, uploadSpeed = 0 }: Torrent) => [
    formatSize(size),
    progress < 1 && (isStopped ? `${Math.floor(progress * 100)}%` : t('Downloading: {percent}%', { percent: Math.floor(progress * 100) })),
    isStopped && t('Stopped'),
    downloadSpeed > 0 && `↓ ${formatSize(downloadSpeed)}/s`,
    uploadSpeed > 0 && `↑ ${formatSize(uploadSpeed)}/s`,
  ].filter(Boolean).join(' · ');
  const count = data?.torrents.length ?? 0;
  return (
    <>
      <Stack.Screen options={{
        title: '',
        headerRight: isAdmin ? () => <IconButton icon="plus" label={t('New torrent')} onPress={() => setAdding('menu')} /> : undefined,
      }}
      />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        data={data?.torrents}
        keyExtractor={({ hash }) => hash}
        getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: TITLE_HEIGHT + ROW_HEIGHT * index, index })}
        ListHeaderComponent={<><Sky /><Title text={t('Torrents')} note={data ? countOf(t, count) : undefined} /></>}
        removeClippedSubviews={false}
        renderItem={({ item, index }) => (
          <Row
            isFirst={index === 0}
            isLast={index === count - 1}
            icon="torrent"
            title={item.name}
            chevron={!isAdmin}
            onMore={isAdmin ? () => setChosen(item) : undefined}
            moreLabel={t('More: {name}', { name: item.name })}
            note={noteOf(item)}
            progress={item.progress < 1 ? item.progress : undefined}
            onPress={() => router.push({ pathname: '/torrents/[hash]', params: { hash: item.hash, name: item.name } })}
          />
        )}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={colors.accent} />}
        ListEmptyComponent={(
          <ListMessage
            error={error}
            isLoading={!data}
            onRetry={pull}
            text={isAdmin
              ? t('No torrents yet. Add one with the plus sign.')
              : t('No torrents have been shared with you yet.')}
          />
        )}
      />
      {chosen && (
        <Menu
          title={chosen.name}
          onClose={() => setChosen(null)}
          items={[
            chosen.isStopped
              ? { title: t('Start'), icon: 'play', onPress: act(({ hash }) => run(() => changeTorrent(hash, 'start'))) }
              : { title: t('Stop'), icon: 'pause', onPress: act(({ hash }) => run(() => changeTorrent(hash, 'stop'))) },
            { title: t('Sharing'), icon: 'share', onPress: act(({ hash, name }) => router.push({ pathname: '/share', params: { hash, name } })) },
            {
              title: t('Delete with its files'), icon: 'trash', danger: true,
              onPress: act(({ hash, name }) => run(() => changeTorrent(hash, 'delete'), {
                title: t('Delete this torrent and its files?'), note: name, button: t('Delete'),
              })),
            },
          ]}
        />
      )}
      {adding === 'menu' && (
        <Menu
          title={t('New torrent')}
          onClose={() => setAdding(null)}
          items={[
            { title: t('A .torrent file'), icon: 'file', onPress: add(() => run(addFile)) },
            { title: t('A magnet link'), icon: 'link', onPress: add(() => setAdding('magnet')) },
          ]}
        />
      )}
      {adding === 'magnet' && (
        <Ask
          title={t('A magnet link')} placeholder="magnet:?xt=urn:btih:…" button={t('Add')}
          onSubmit={(magnet) => run(() => addTorrent(magnet))} onClose={() => setAdding(null)}
        />
      )}
    </>
  );
}
