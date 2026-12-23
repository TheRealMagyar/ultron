import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Cells } from '@/components/cells';
import { Field } from '@/components/form';
import { SkyList } from '@/components/sky-list';
import { Button } from '@/components/ui';
import { attempt } from '@/lib/admin';
import { runQuery, type Found } from '@/lib/databases';
import { countOf, useT } from '@/lib/i18n';
import { useColors } from '@/lib/theme';

export default function QueryScreen() {
  const t = useT();
  const colors = useColors();
  const { database = '' } = useLocalSearchParams<{ database: string }>();
  const [sql, setSql] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [isBusy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    await attempt(async () => { setFound(await runQuery(database, sql)); });
    setBusy(false);
  }

  return (
    <>
      <Stack.Screen options={{ title: t('Query') }} />
      <SkyList
        load={{ error: null, pulling: false, pull: () => void run() }}
        items={found?.rows.map((values, index) => ({ values, index })) ?? []}
        keyOf={({ index }) => String(index)}
        header={(
          <View style={{ gap: 12, padding: 14 }}>
            <Field label={`SQL · ${database}`} value={sql} onChangeText={setSql} multiline autoCapitalize="none" autoCorrect={false} placeholder="SELECT * FROM …" />
            <Button title={t('Run')} icon="play" kind="primary" busy={isBusy} disabled={!sql.trim()} onPress={() => void run()} />
            {found && <Text style={{ color: colors.muted, fontSize: 14, marginLeft: 10 }}>{countOf(t, found.rows.length)}{found.hasMore ? '+' : ''}</Text>}
          </View>
        )}
        empty={found ? t('Nothing has been found.') : t('A query here can only read. Rows can be changed on the page of the table.')}
        renderItem={({ values }) => <Cells names={found?.columns ?? []} values={values} />}
      />
    </>
  );
}
