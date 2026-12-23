import { router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { SkyList } from '@/components/sky-list';
import { Button, Row } from '@/components/ui';
import { listTables } from '@/lib/databases';
import { formatSize, useT } from '@/lib/i18n';
import { useLoad } from '@/lib/use-load';

export default function TablesScreen() {
  const t = useT();
  const { database = '' } = useLocalSearchParams<{ database: string }>();
  const loaded = useLoad(`tables ${database}`, () => listTables(database));
  return (
    <>
      <Stack.Screen options={{ title: database }} />
      <SkyList
        load={loaded}
        items={loaded.data?.tables}
        keyOf={({ schema, name }) => `${schema}.${name}`}
        header={(
          <View style={{ padding: 14 }}>
            <Button title={t('Write a query')} icon="play" onPress={() => router.push({ pathname: '/manage/query', params: { database } })} />
          </View>
        )}
        empty={t('No tables yet.')}
        renderItem={({ schema, name, rows, bytes }, edges) => (
          <Row
            {...edges} icon="list" title={schema === 'public' ? name : `${schema}.${name}`} chevron
            // The server estimates the number of rows, and does not know it for a new table.
            note={[rows >= 0 && t('about {count} rows', { count: rows }), formatSize(bytes)].filter(Boolean).join(' · ')}
            onPress={() => router.push({ pathname: '/manage/table', params: { database, schema, table: name } })}
          />
        )}
      />
    </>
  );
}
