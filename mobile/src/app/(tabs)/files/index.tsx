import { router, Stack } from 'expo-router';
import { FlatList, Pressable, RefreshControl, Text, useWindowDimensions } from 'react-native';
import { Planet } from '@/components/planet';
import { Sky, Title } from '@/components/sky';
import { ListMessage } from '@/components/ui';
import { listBuckets } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { FONT, themed, useColors } from '@/lib/theme';
import { useLoad } from '@/lib/use-load';

const GAP = 12;
const EDGE = 14;

export default function BucketsScreen() {
  const styles = useStyles();
  const t = useT();
  const colors = useColors();
  const session = useSession();
  const { width } = useWindowDimensions();
  const { data, error, pulling, pull } = useLoad('buckets', listBuckets);
  const columns = Math.max(2, Math.floor(width / 220));
  const side = Math.floor((width - 2 * EDGE - (columns - 1) * GAP) / columns);
  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <FlatList
        // The number of columns can only change with a new list.
        key={columns}
        numColumns={columns}
        contentInsetAdjustmentBehavior="automatic"
        columnWrapperStyle={{ gap: GAP, paddingHorizontal: EDGE, marginBottom: GAP }}
        data={data?.buckets}
        keyExtractor={(name) => name}
        ListHeaderComponent={(
          <>
            <Sky />
            <Title text={t('Files')} note={session ? `${session.user.username} · ${session.server.replace(/^https?:\/\//, '')}` : undefined} />
          </>
        )}
        removeClippedSubviews={false}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item}
            onPress={() => router.push({ pathname: '/files/folder', params: { bucket: item } })}
            style={({ pressed }) => [styles.card, { width: side, height: side }, pressed && styles.pressed]}
          >
            <Planet name={item} size={side * 0.62} />
            <Text style={styles.name} numberOfLines={1} ellipsizeMode="middle" maxFontSizeMultiplier={1.25}>{item}</Text>
          </Pressable>
        )}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={colors.accent} />}
        ListEmptyComponent={(
          <ListMessage
            error={error}
            isLoading={!data}
            onRetry={pull}
            text={session?.user.admin
              ? t('No buckets yet. You can create one on the Files page of the desktop app.')
              : t('No files have been shared with you yet.')}
          />
        )}
      />
    </>
  );
}

const useStyles = themed((colors) => ({
  card: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 12, borderRadius: 26, backgroundColor: `${colors.solid}d8`, borderWidth: 1, borderColor: colors.line },
  pressed: { backgroundColor: colors.pressed },
  name: { color: colors.text, fontFamily: FONT.bold, fontSize: 18 },
}));
