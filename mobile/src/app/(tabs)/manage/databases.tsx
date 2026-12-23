import { router, Stack } from 'expo-router';
import { SkyList } from '@/components/sky-list';
import { Row } from '@/components/ui';
import { listDatabases } from '@/lib/databases';
import { formatSize, useT } from '@/lib/i18n';
import { useLoad } from '@/lib/use-load';

export default function DatabasesScreen() {
  const t = useT();
  const loaded = useLoad('databases', listDatabases);
  return (
    <>
      <Stack.Screen options={{ title: t('Databases') }} />
      <SkyList
        load={loaded}
        items={loaded.data?.databases}
        keyOf={({ name }) => name}
        empty={t('No databases yet.')}
        renderItem={({ name, bytes }, edges) => (
          <Row {...edges} icon="database" title={name} note={formatSize(bytes)} chevron onPress={() => router.push({ pathname: '/manage/tables', params: { database: name } })} />
        )}
      />
    </>
  );
}
