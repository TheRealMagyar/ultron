import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { Cells } from '@/components/cells';
import { SkyList } from '@/components/sky-list';
import { IconButton } from '@/components/ui';
import { keyOfTable, readPage, type Place } from '@/lib/databases';
import { countOf, useT } from '@/lib/i18n';
import { useColors } from '@/lib/theme';
import { useLoad } from '@/lib/use-load';

export default function TableScreen() {
  const t = useT();
  const colors = useColors();
  const { database = '', schema = '', table = '' } = useLocalSearchParams<Place>();
  const place = { database, schema, table };
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed.trim()), typed ? 350 : 0);
    return () => clearTimeout(timer);
  }, [typed]);
  const loaded = useLoad(search ? `${keyOfTable(place)}\n${search}` : keyOfTable(place), () => readPage(place, search));
  const { data, isCurrent, change } = loaded;
  const names = data?.columns.map(({ name }) => name) ?? [];
  const count = data?.rows.length ?? 0;
  const isMore = data !== undefined && (data.hasMore || count < data.total);
  const loadingMore = useRef(false);

  async function loadMore() {
    if (!data || !isMore || !isCurrent || loadingMore.current) return;
    loadingMore.current = true;
    try {
      const next = await readPage(place, search, data.rows.length);
      const known = new Set(data.rows.map(({ key }) => key.join()));
      const added = next.rows.filter(({ key }) => !known.has(key.join()));
      change({ ...next, ...(!added.length && { hasMore: false, total: count }), rows: [...data.rows, ...added] });
    } catch {
      // Scrolling again tries again.
    }
    loadingMore.current = false;
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: table,
          headerRight: () => <IconButton icon="plus" label={t('New row')} onPress={() => router.push({ pathname: '/row', params: place })} />,
          headerSearchBarOptions: {
            placeholder: t('Search in this table'),
            cancelButtonText: t('Cancel'),
            autoCapitalize: 'none',
            onChangeText: ({ nativeEvent }) => setTyped(nativeEvent.text),
            onCancelButtonPress: () => setTyped(''),
            textColor: colors.text,
            tintColor: colors.accent,
          },
        }}
      />
      <SkyList
        load={loaded}
        items={data?.rows}
        keyOf={({ key }) => key.join()}
        header={<Text style={{ color: colors.muted, fontSize: 14, paddingHorizontal: 24, paddingVertical: 14 }}>{data ? `${countOf(t, data.total)}${data.hasMore ? '+' : ''}` : ''}</Text>}
        empty={search ? t('Nothing has been found.') : t('This table is empty.')}
        renderItem={({ key, values }) => (
          <Cells names={names} values={values} onPress={() => router.push({ pathname: '/row', params: { ...place, rowKey: JSON.stringify(key) } })} />
        )}
        onEnd={() => void loadMore()}
        footer={isMore ? <ActivityIndicator color={colors.accent} style={{ padding: 20 }} /> : undefined}
      />
    </>
  );
}
