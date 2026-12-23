import { router, Stack, useLocalSearchParams } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, Pressable, RefreshControl, Text, useWindowDimensions, View } from 'react-native';
import { Icon } from '@/components/icon';
import { Menu } from '@/components/menu';
import type { MenuItem } from '@/components/menu-types';
import { Sky } from '@/components/sky';
import { Badge, IconButton, ListMessage, Row, ROW_HEIGHT } from '@/components/ui';
import { UploadButton } from '@/components/upload-button';
import { deleteFile, filePath, listFolder, messageOf, thumbPath, type Entry, type FileEntry } from '@/lib/api';
import { countOf, formatDate, formatSize, useLanguage, useT } from '@/lib/i18n';
import { hasThumbnail, kindOf } from '@/lib/kinds';
import { openFile, type Openable } from '@/lib/open';
import { asPictures, newestFirst } from '@/lib/order';
import { useSession } from '@/lib/session';
import { FONT, themed, useColors } from '@/lib/theme';
import { download, useUploaded } from '@/lib/transfers';
import { useLoad } from '@/lib/use-load';

const TOOLS_HEIGHT = 52;
const EDGE = 14;
const GAP = 10;
const NAME_HEIGHT = 30;

const iconOf = (name: string) => {
  const kind = kindOf(name, Platform.OS);
  return kind === 'other' ? 'file' : kind;
};

const layoutOf = (_: unknown, index: number) => ({ length: ROW_HEIGHT, offset: TOOLS_HEIGHT + ROW_HEIGHT * index, index });
const keyOf = (entry: Entry) => entry.path;

type EntryProps = { bucket: string; entry: Entry; onOpen: (entry: Entry) => void; onMore: (entry: Entry) => void; isAdmin: boolean };

const pictureOf = (bucket: string, entry: FileEntry) => (entry.download && hasThumbnail(entry.name) ? thumbPath(bucket, entry) : undefined);

// Memoised, so that loading more does not draw the rows again that are already there.
const EntryRow = memo(function EntryRow({ bucket, entry, onOpen, onMore, isAdmin, isFirst, isLast }: EntryProps & { isFirst: boolean; isLast: boolean }) {
  const t = useT();
  useLanguage();
  const edges = { isFirst, isLast };
  const moreLabel = t('More: {name}', { name: entry.name });
  if (entry.type === 'folder') {
    return (
      <Row
        {...edges} icon="folder" title={entry.name} chevron={!isAdmin} onPress={() => onOpen(entry)}
        onMore={isAdmin ? () => onMore(entry) : undefined} moreLabel={moreLabel}
      />
    );
  }
  return (
    <Row
      {...edges}
      icon={iconOf(entry.name)}
      picture={pictureOf(bucket, entry)}
      title={entry.name}
      note={[formatSize(entry.size), entry.modified && formatDate(entry.modified)].filter(Boolean).join(' · ')}
      onPress={entry.download ? () => onOpen(entry) : undefined}
      onMore={entry.download || entry.delete ? () => onMore(entry) : undefined}
      moreLabel={moreLabel}
    />
  );
});

const EntryTile = memo(function EntryTile({ bucket, entry, onOpen, onMore, isAdmin, side }: EntryProps & { side: number }) {
  const styles = useStyles();
  const isFolder = entry.type === 'folder';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={entry.name}
      onPress={isFolder || entry.download ? () => onOpen(entry) : undefined}
      onLongPress={isAdmin || (!isFolder && (entry.download || entry.delete)) ? () => onMore(entry) : undefined}
      style={({ pressed }) => ({ width: side, height: side + NAME_HEIGHT, opacity: pressed ? 0.6 : 1 })}
    >
      <Badge icon={isFolder ? 'folder' : iconOf(entry.name)} size={side} picture={isFolder ? undefined : pictureOf(bucket, entry)} />
      <Text style={styles.tileName} numberOfLines={1} ellipsizeMode="middle" maxFontSizeMultiplier={1.15}>{entry.name}</Text>
    </Pressable>
  );
});

export default function FolderScreen() {
  const { bucket = '', folder = '' } = useLocalSearchParams<{ bucket: string; folder?: string }>();
  const styles = useStyles();
  const t = useT();
  const colors = useColors();
  const { width } = useWindowDimensions();
  const session = useSession();
  const newest = newestFirst.use();
  const isGrid = asPictures.use();
  const columns = isGrid ? Math.max(3, Math.floor(width / 170)) : 1;
  const side = Math.floor((width - 2 * EDGE - (columns - 1) * GAP) / columns);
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
  const [chosen, setChosen] = useState<Entry | null>(null);
  const file = chosen?.type === 'file' ? chosen : null;
  const isAdmin = session?.user.admin ?? false;
  const loadingMore = useRef(false);
  const entries = data?.entries;
  const count = entries?.length ?? 0;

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

  const act = <Chosen extends Entry>(entry: Chosen | null, work: (entry: Chosen) => void) => () => {
    setChosen(null);
    // iOS shows nothing over a menu that is still closing.
    if (entry) setTimeout(() => work(entry), 400);
  };
  const actions: (MenuItem | false | undefined)[] = [
    file?.download && {
      title: t('Save or send'), icon: 'download', onPress: act(file, (entry) => download(filePath(bucket, entry.path), entry.name, entry.size, 'share')),
    },
    isAdmin && !!file && {
      title: t('Public link'), icon: 'link', onPress: act(file, (entry) => router.push({ pathname: '/link', params: { bucket, path: entry.path } })),
    },
    isAdmin && {
      title: t('Sharing'), icon: 'share', onPress: act(chosen, ({ path, name }) => router.push({ pathname: '/share', params: { bucket, path, name } })),
    },
    file?.delete && { title: t('Delete'), icon: 'trash', danger: true, onPress: act(file, askDelete) },
  ];

  return (
    <>
      <Stack.Screen
        options={{
          title: folder ? folder.split('/').at(-2) : bucket,
          headerRight: data?.upload ? () => <UploadButton bucket={bucket} folder={folder} /> : undefined,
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
        // The number of columns can only change with a new list.
        key={columns}
        numColumns={columns}
        columnWrapperStyle={isGrid ? { gap: GAP, paddingHorizontal: EDGE, marginBottom: GAP } : undefined}
        removeClippedSubviews={false}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        data={entries}
        keyExtractor={keyOf}
        getItemLayout={isGrid ? undefined : layoutOf}
        ListHeaderComponent={(
          <>
            <Sky />
            <View style={styles.tools}>
              <Text style={styles.count}>{data ? countOf(t, data.total) : ''}</Text>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => newestFirst.set(!newest)} style={styles.order}>
                <Icon name="sort" color={colors.accent} size={18} />
                <Text style={styles.orderText}>{newest ? t('Newest first') : t('By name')}</Text>
              </Pressable>
              <IconButton
                icon={isGrid ? 'list' : 'grid'}
                label={isGrid ? t('Show as a list') : t('Show as pictures')}
                onPress={() => asPictures.set(!isGrid)}
              />
            </View>
          </>
        )}
        renderItem={({ item, index }) => (isGrid
          ? <EntryTile bucket={bucket} entry={item} onOpen={open} onMore={setChosen} isAdmin={isAdmin} side={side} />
          : (
            <EntryRow
              bucket={bucket} entry={item} onOpen={open} onMore={setChosen} isAdmin={isAdmin}
              isFirst={index === 0} isLast={index === count - 1}
            />
          ))}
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

const useStyles = themed((colors) => ({
  tools: { flexDirection: 'row', alignItems: 'center', gap: 6, height: TOOLS_HEIGHT, paddingLeft: 24, paddingRight: 16 },
  count: { flex: 1, color: colors.muted, fontSize: 14 },
  order: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 10 },
  orderText: { color: colors.accent, fontFamily: FONT.medium, fontSize: 15 },
  tileName: { height: NAME_HEIGHT, paddingTop: 6, color: colors.text, fontSize: 12.5, textAlign: 'center' },
}));
