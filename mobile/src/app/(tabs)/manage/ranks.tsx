import { router, Stack } from 'expo-router';
import { SkyList } from '@/components/sky-list';
import { IconButton, Row } from '@/components/ui';
import { readPeople, type Rank } from '@/lib/admin';
import { useT } from '@/lib/i18n';
import { useLoad } from '@/lib/use-load';

export default function RanksScreen() {
  const t = useT();
  const people = useLoad('people', readPeople);
  const rightsOf = (rank: Rank) => (rank.admin ? t('Everything') : [
    rank.download && t('Download'), rank.upload && t('Upload'), rank.delete && t('Delete'), rank.torrents && t('Torrents'),
  ].filter(Boolean).join(', ') || t('Only viewing'));
  return (
    <>
      <Stack.Screen options={{ title: t('Ranks'), headerRight: () => <IconButton icon="plus" label={t('New rank')} onPress={() => router.push('/rank')} /> }} />
      <SkyList
        load={people}
        items={people.data?.ranks}
        keyOf={({ id }) => String(id)}
        empty=""
        renderItem={(rank, edges) => (
          <Row
            {...edges} icon="rank" title={rank.name} note={`${rightsOf(rank)} · ${t('{count} users', { count: rank.users })}`}
            onPress={() => { if (!rank.admin) router.push({ pathname: '/rank', params: { id: rank.id } }); }} chevron={!rank.admin}
          />
        )}
      />
    </>
  );
}
