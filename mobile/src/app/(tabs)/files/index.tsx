import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, useWindowDimensions } from 'react-native';
import { Ask } from '@/components/ask';
import { Menu } from '@/components/menu';
import { Planet } from '@/components/planet';
import { Sky, Title } from '@/components/sky';
import { IconButton, ListMessage } from '@/components/ui';
import { useAttempt } from '@/lib/admin';
import { createBucket, deleteBucket, listBuckets } from '@/lib/api';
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
  const { data, error, pulling, pull, reload } = useLoad('buckets', listBuckets);
  const run = useAttempt(reload);
  const isAdmin = session?.user.admin ?? false;
  const [chosen, setChosen] = useState('');
  const [isAsking, setAsking] = useState(false);
  // iOS shows nothing over a menu that is still closing.
  const act = (work: (bucket: string) => void) => () => {
    setChosen('');
    setTimeout(() => work(chosen), 400);
  };
  const columns = Math.max(2, Math.floor(width / 220));
  const side = Math.floor((width - 2 * EDGE - (columns - 1) * GAP) / columns);
  return (
    <>
      <Stack.Screen options={{
        title: '',
        headerRight: isAdmin ? () => <IconButton icon="plus" label={t('New bucket')} onPress={() => setAsking(true)} /> : undefined,
      }}
      />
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
            onLongPress={isAdmin ? () => setChosen(item) : undefined}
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
            text={isAdmin
              ? t('No buckets yet. Create one with the plus sign.')
              : t('No files have been shared with you yet.')}
          />
        )}
      />
      {chosen !== '' && (
        <Menu
          title={chosen}
          onClose={() => setChosen('')}
          items={[
            { title: t('Sharing'), icon: 'share', onPress: act((bucket) => router.push({ pathname: '/share', params: { bucket, name: bucket } })) },
            {
              title: t('Delete'), icon: 'trash', danger: true,
              onPress: act((bucket) => run(() => deleteBucket(bucket), { title: t('Delete this bucket?'), note: bucket, button: t('Delete') })),
            },
          ]}
        />
      )}
      {isAsking && (
        <Ask
          title={t('New bucket')} note={t('A name can have 3–63 lowercase letters, numbers and dashes.')} button={t('Create')}
          onSubmit={(name) => run(() => createBucket(name))} onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}

const useStyles = themed((colors) => ({
  card: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 12, borderRadius: 26, backgroundColor: `${colors.solid}d8`, borderWidth: 1, borderColor: colors.line },
  pressed: { backgroundColor: colors.pressed },
  name: { color: colors.text, fontFamily: FONT.bold, fontSize: 18 },
}));
