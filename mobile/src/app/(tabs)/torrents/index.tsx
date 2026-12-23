import { router, Stack } from 'expo-router';
import { FlatList, RefreshControl } from 'react-native';
import { Sky, Title, TITLE_HEIGHT } from '@/components/sky';
import { ListMessage, Row, ROW_HEIGHT } from '@/components/ui';
import { listTorrents } from '@/lib/api';
import { countOf, formatSize, useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useLoad } from '@/lib/use-load';

const REFRESH_MS = 10_000;

export default function TorrentsScreen() {
  const t = useT();
  const colors = useColors();
  const session = useSession();
  // It asks again only while something is downloading on the server.
  const { data, error, pulling, pull } = useLoad('torrents', listTorrents, ({ torrents }) => (
    torrents.some(({ progress }) => progress < 1) ? REFRESH_MS : null
  ));
  const count = data?.torrents.length ?? 0;
  return (
    <>
      <Stack.Screen options={{ title: '' }} />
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
            chevron
            note={item.progress < 1
              ? `${formatSize(item.size)} · ${t('Downloading: {percent}%', { percent: Math.floor(item.progress * 100) })}`
              : formatSize(item.size)}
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
            text={session?.user.admin
              ? t('No torrents yet. You can add one on the Torrents page of the desktop app.')
              : t('No torrents have been shared with you yet.')}
          />
        )}
      />
    </>
  );
}
