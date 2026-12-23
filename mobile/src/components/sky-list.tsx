import type { ReactElement } from 'react';
import { FlatList, RefreshControl } from 'react-native';
import type { Text } from '@/lib/i18n';
import { useColors } from '@/lib/theme';
import { Sky } from './sky';
import { ListMessage } from './ui';

/** A list of rows with the stars above it, and with what stands in its place while there is nothing to show. */
export function SkyList<Item>({ load, items, keyOf, header, empty, renderItem, onEnd, footer }: {
  load: { error: Text | null; pulling: boolean; pull: () => void }; items: Item[] | undefined; keyOf: (item: Item) => string; header?: ReactElement;
  empty: string; renderItem: (item: Item, edges: { isFirst: boolean; isLast: boolean }) => ReactElement; onEnd?: () => void; footer?: ReactElement;
}) {
  const colors = useColors();
  const count = items?.length ?? 0;
  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      data={items}
      keyExtractor={keyOf}
      ListHeaderComponent={<><Sky />{header}</>}
      removeClippedSubviews={false}
      renderItem={({ item, index }) => renderItem(item, { isFirst: index === 0, isLast: index === count - 1 })}
      onEndReached={onEnd}
      onEndReachedThreshold={1}
      refreshControl={<RefreshControl refreshing={load.pulling} onRefresh={load.pull} tintColor={colors.accent} />}
      ListEmptyComponent={<ListMessage error={load.error} isLoading={!items} text={empty} onRetry={load.pull} />}
      ListFooterComponent={footer}
    />
  );
}
