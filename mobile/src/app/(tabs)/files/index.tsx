import { router, Stack } from 'expo-router';
import { FlatList, RefreshControl } from 'react-native';
import { ListMessage, Row, ROW_HEIGHT } from '@/components/ui';
import { listBuckets } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useLoad } from '@/lib/use-load';

export default function BucketsScreen() {
  const t = useT();
  const colors = useColors();
  const session = useSession();
  const { data, error, pulling, pull } = useLoad('buckets', listBuckets);
  return (
    <>
      <Stack.Screen options={{ title: t('Files') }} />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        data={data?.buckets}
        keyExtractor={(name) => name}
        getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
        renderItem={({ item }) => (
          <Row icon="storage" title={item} chevron onPress={() => router.push({ pathname: '/files/folder', params: { bucket: item } })} />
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
