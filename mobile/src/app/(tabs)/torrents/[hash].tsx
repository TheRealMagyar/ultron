import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Platform, RefreshControl, View } from 'react-native';
import { Menu } from '@/components/menu';
import { Sky } from '@/components/sky';
import { ListMessage, Row, ROW_HEIGHT } from '@/components/ui';
import { torrentFiles, torrentPath, type TorrentFile } from '@/lib/api';
import { formatSize, useT } from '@/lib/i18n';
import { baseName, kindOf } from '@/lib/kinds';
import { openFile, type Openable } from '@/lib/open';
import { useColors } from '@/lib/theme';
import { download } from '@/lib/transfers';
import { useLoad } from '@/lib/use-load';

const HEAD = 12;

export default function TorrentScreen() {
  const { hash = '', name = '' } = useLocalSearchParams<{ hash: string; name?: string }>();
  const t = useT();
  const colors = useColors();
  const { data, error, pulling, pull } = useLoad(`torrent ${hash}`, () => torrentFiles(hash));
  const count = data?.files.length ?? 0;
  const [chosen, setChosen] = useState<TorrentFile | null>(null);

  function open(file: TorrentFile) {
    const files = (data?.files ?? []).filter((item) => item.download);
    const openable = files.map((item): Openable => ({ name: item.name, path: torrentPath(hash, item.index), size: item.size }));
    openFile(openable[files.indexOf(file)]!, openable);
  }

  function save() {
    const file = chosen!;
    setChosen(null);
    download(torrentPath(hash, file.index), file.name, file.size, 'share');
  }

  return (
    <>
      <Stack.Screen options={{ title: name }} />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        data={data?.files}
        keyExtractor={({ index }) => String(index)}
        getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: HEAD + ROW_HEIGHT * index, index })}
        ListHeaderComponent={<><Sky /><View style={{ height: HEAD }} /></>}
        removeClippedSubviews={false}
        renderItem={({ item, index }) => {
          const kind = kindOf(item.name, Platform.OS);
          return (
            <Row
              isFirst={index === 0}
              isLast={index === count - 1}
              icon={kind === 'other' ? 'file' : kind}
              title={baseName(item.name)}
              note={item.ready ? formatSize(item.size) : `${formatSize(item.size)} · ${t('Not finished yet')}`}
              onPress={item.download ? () => open(item) : undefined}
              onMore={item.download ? () => setChosen(item) : undefined}
              moreLabel={t('More: {name}', { name: baseName(item.name) })}
            />
          );
        }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={colors.accent} />}
        ListEmptyComponent={<ListMessage error={error} isLoading={!data} text={t('This folder is empty.')} onRetry={pull} />}
      />
      {chosen && (
        <Menu
          title={baseName(chosen.name)}
          onClose={() => setChosen(null)}
          items={[{ title: t('Save or send'), icon: 'download', onPress: save }]}
        />
      )}
    </>
  );
}
