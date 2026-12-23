import { Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Pills } from '@/components/form';
import { SkyList } from '@/components/sky-list';
import { readActivity, type Activity, type Group } from '@/lib/admin';
import { formatTime, useT } from '@/lib/i18n';
import { themed, useColors } from '@/lib/theme';
import { useLoad } from '@/lib/use-load';

function Entry({ entry, isFirst, isLast }: { entry: Activity; isFirst: boolean; isLast: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  const from = [formatTime(entry.at), entry.device, entry.address].filter(Boolean).join(' · ');
  return (
    <View style={[styles.entry, isFirst && styles.first, isLast && styles.last]}>
      <Text style={[styles.text, entry.isWarning && { color: colors.danger }]}>
        {entry.username && <Text style={{ color: colors.accent }}>{entry.username} · </Text>}{entry.text}
      </Text>
      {(entry.target || entry.detail) && <Text style={styles.note} numberOfLines={2}>{[entry.target, entry.detail].filter(Boolean).join(' · ')}</Text>}
      <Text style={styles.note} numberOfLines={1}>{from}</Text>
    </View>
  );
}

export default function ActivityScreen() {
  const styles = useStyles();
  const colors = useColors();
  const t = useT();
  const [group, setGroup] = useState<Group | 'all'>('all');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed.trim()), typed ? 350 : 0);
    return () => clearTimeout(timer);
  }, [typed]);
  const chosen = group === 'all' ? undefined : group;
  const loaded = useLoad(`activity ${group}\n${search}`, () => readActivity(chosen, search));
  const { data, isCurrent, change } = loaded;
  const loadingMore = useRef(false);

  async function loadMore() {
    if (!data?.older || !isCurrent || loadingMore.current) return;
    loadingMore.current = true;
    try {
      const next = await readActivity(chosen, search, data.older);
      change({ ...next, rows: [...data.rows, ...next.rows] });
    } catch {
      // Scrolling again tries again.
    }
    loadingMore.current = false;
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: t('Activity'),
          headerSearchBarOptions: {
            placeholder: t('Name, file or address'),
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
        keyOf={({ id }) => id}
        header={(
          <View style={styles.groups}>
            <Pills label="" value={group} onChange={setGroup} options={[['all', t('All')], ['logins', t('Sign-ins')], ['files', t('Files')], ['admin', t('Admin')]]} />
          </View>
        )}
        empty={t('Nothing has been recorded.')}
        renderItem={(entry, edges) => <Entry entry={entry} {...edges} />}
        onEnd={() => void loadMore()}
        footer={data?.older ? <ActivityIndicator color={colors.accent} style={{ padding: 20 }} /> : undefined}
      />
    </>
  );
}

const useStyles = themed((colors) => ({
  groups: { paddingHorizontal: 14, paddingVertical: 14 },
  entry: { gap: 3, marginHorizontal: 14, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.solid, borderBottomWidth: 1, borderColor: colors.line },
  first: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  last: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20, borderBottomWidth: 0 },
  text: { color: colors.text, fontSize: 15, fontWeight: '500' },
  note: { color: colors.muted, fontSize: 13 },
}));
