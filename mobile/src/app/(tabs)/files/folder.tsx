import { router, Stack, useLocalSearchParams } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, RefreshControl, View } from 'react-native';
import type { IconName } from '@/components/icon';
import { Menu } from '@/components/menu';
import type { MenuItem } from '@/components/menu-types';
import { IconButton, ListMessage, Row, ROW_HEIGHT } from '@/components/ui';
import { UploadButton } from '@/components/upload-button';
import { deleteFile, filePath, listFolder, messageOf, type Entry, type FileEntry } from '@/lib/api';
import { formatDate, formatSize, useLanguage, useT } from '@/lib/i18n';
import { kindOf } from '@/lib/kinds';
import { openFile, type Openable } from '@/lib/open';
import { setNewestFirst, useNewestFirst } from '@/lib/order';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { download, useUploaded } from '@/lib/transfers';
import { useLoad } from '@/lib/use-load';

const iconOf = (name: string): IconName => {
  const kind = kindOf(name, Platform.OS);
  return kind === 'other' ? 'file' : kind;
};

const layoutOf = (_: unknown, index: number) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index });
const keyOf = (entry: Entry) => entry.path;

// Memoised, so that loading more does not draw the rows again that are already there.
const EntryRow = memo(function EntryRow({ entry, onOpen, onMore }: { entry: Entry; onOpen: (entry: Entry) => void; onMore: (entry: FileEntry) => void }) {
  const t = useT();
  useLanguage();
  if (entry.type === 'folder') return <Row icon="folder" title={entry.name} chevron onPress={() => onOpen(entry)} />;
  return (
    <Row
      icon={iconOf(entry.name)}
      title={entry.name}
      note={[formatSize(entry.size), entry.modified && formatDate(entry.modified)].filter(Boolean).join(' · ')}
      onPress={entry.download ? () => onOpen(entry) : undefined}
      onMore={entry.download || entry.delete ? () => onMore(entry) : undefined}
      moreLabel={t('More: {name}', { name: entry.name })}
    />
  );
});

export default function FolderScreen() {
  const { bucket = '', folder = '' } = useLocalSearchParams<{ bucket: string; folder?: string }>();
  const t = useT();
  const colors = useColors();
  const session = useSession();
  const newest = useNewestFirst();
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  // The server is asked only when the typing pauses.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed.trim()), typed ? 350 : 0);
    return () => clearTimeout(timer);
  }, [typed]);
  const arrangement = { search, newest };
  const { data, isCurrent, error, pulling, pull, reload, change } = useLoad(
    `${bucket}/${folder}\n${search}\n${newest}`,
    () => listFolder(bucket, folder, arrangement),
  );
  const [chosen, setChosen] = useState<FileEntry | null>(null);
  const loadingMore = useRef(false);
  const entries = data?.entries;

  const uploaded = useUploaded();
  const seen = useRef(uploaded.count);
  useEffect(() => {
    if (seen.current === uploaded.count) return;
    seen.current = uploaded.count;
    if (uploaded.bucket === bucket && uploaded.folder === folder) void reload();
  }, [uploaded, bucket, folder, reload]);

  const open = useCallback((entry: Entry) => {
    if (entry.type === 'folder') {
      router.push({ pathname: '/files/folder', params: { bucket, folder: entry.path } });
      return;
    }
    const files = (entries ?? []).filter((item): item is FileEntry => item.type === 'file' && item.download);
    const openable = files.map((file): Openable => ({ name: file.name, path: filePath(bucket, file.path), size: file.size }));
    openFile(openable[files.indexOf(entry)]!, openable);
  }, [bucket, entries]);

  async function loadMore() {
    if (!data || !isCurrent || data.entries.length >= data.total || loadingMore.current) return;
    loadingMore.current = true;
    try {
      const next = await listFolder(bucket, folder, arrangement, data.entries.length);
      // Something may have been added or deleted since the previous page.
      const known = new Set(data.entries.map(keyOf));
      const added = next.entries.filter((entry) => !known.has(entry.path));
      change({ ...next, total: added.length ? next.total : data.entries.length, entries: [...data.entries, ...added] });
    } catch {
      // Scrolling again tries again.
    }
    loadingMore.current = false;
  }

  function askDelete(entry: FileEntry) {
    Alert.alert(t('Delete this file?'), entry.name, [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: () => {
          deleteFile(bucket, entry.path).then(reload).catch((problem) => Alert.alert(t(messageOf(problem))));
        },
      },
    ]);
  }

  const act = (work: (entry: FileEntry) => void) => () => {
    const entry = chosen!;
    setChosen(null);
    // iOS shows nothing over a menu that is still closing.
    setTimeout(() => work(entry), 400);
  };
  const actions: (MenuItem | false | undefined)[] = [
    chosen?.download && {
      title: t('Save or send'), icon: 'download', onPress: act((entry) => download(filePath(bucket, entry.path), entry.name, entry.size, 'share')),
    },
    session?.user.admin && {
      title: t('Public link'), icon: 'link', onPress: act((entry) => router.push({ pathname: '/link', params: { bucket, path: entry.path } })),
    },
    chosen?.delete && { title: t('Delete'), icon: 'trash', danger: true, onPress: act(askDelete) },
  ];

  return (
    <>
      <Stack.Screen
        options={{
          title: folder ? folder.split('/').at(-2) : bucket,
          headerRight: () => (
            <View style={{ flexDirection: 'row' }}>
              <IconButton
                icon="sort"
                label={newest ? t('Order by name') : t('Newest first')}
                color={newest ? colors.accent : colors.muted}
                onPress={() => setNewestFirst(!newest)}
              />
              {data?.upload && <UploadButton bucket={bucket} folder={folder} />}
            </View>
          ),
          headerSearchBarOptions: {
            placeholder: t('Search in this folder'),
            cancelButtonText: t('Cancel'),
            autoCapitalize: 'none',
            hideWhenScrolling: true,
            onChangeText: ({ nativeEvent }) => setTyped(nativeEvent.text),
            onCancelButtonPress: () => setTyped(''),
            textColor: colors.text,
            tintColor: colors.accent,
          },
        }}
      />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        data={entries}
        keyExtractor={keyOf}
        getItemLayout={layoutOf}
        renderItem={({ item }) => <EntryRow entry={item} onOpen={open} onMore={setChosen} />}
        initialNumToRender={14}
        maxToRenderPerBatch={14}
        windowSize={7}
        onEndReached={loadMore}
        onEndReachedThreshold={1}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={colors.accent} />}
        ListEmptyComponent={<ListMessage error={error} isLoading={!data} text={search ? t('Nothing has this name here.') : t('This folder is empty.')} onRetry={pull} />}
        ListFooterComponent={data && data.entries.length < data.total ? <ActivityIndicator color={colors.accent} style={{ padding: 20 }} /> : undefined}
      />
      {chosen && <Menu title={chosen.name} items={actions.filter((item) => !!item)} onClose={() => setChosen(null)} />}
    </>
  );
}
