import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { Text, View } from 'react-native';
import { SkyList } from '@/components/sky-list';
import { useT } from '@/lib/i18n';
import { readLog, textOf, type LogLine } from '@/lib/projects';
import { themed, useColors } from '@/lib/theme';
import { useLoad } from '@/lib/use-load';

const REFRESH_MS = 4_000;
const MAX_LINES = 500;

const timeOf = (time: number) => new Date(time).toTimeString().slice(0, 8);

/** The newest line is at the top, so a running project can be followed without scrolling. */
export default function LogScreen() {
  const styles = useStyles();
  const colors = useColors();
  const t = useT();
  const { id = '', name = '' } = useLocalSearchParams<{ id: string; name?: string }>();
  const known = useRef<LogLine[]>([]);
  const loaded = useLoad<LogLine[]>(`log ${id}`, async () => {
    // Only the lines that are new since the last time travel over the network.
    const { lines, reset } = await readLog(id, known.current[0]?.n ?? 0);
    known.current = [...lines.reverse(), ...(reset ? [] : known.current)].slice(0, MAX_LINES);
    return known.current;
  }, () => REFRESH_MS);
  return (
    <>
      <Stack.Screen options={{ title: name }} />
      <SkyList
        load={loaded}
        items={loaded.data}
        keyOf={({ n }) => String(n)}
        header={<View style={{ height: 12 }} />}
        empty={t('The project has written nothing yet.')}
        renderItem={(line) => (
          <View style={styles.line}>
            <Text style={styles.time}>{timeOf(line.time)}</Text>
            <Text selectable style={[styles.text, line.kind === 'err' && { color: colors.danger }, line.kind === 'info' && { color: colors.accent }]}>{textOf(line, t)}</Text>
          </View>
        )}
      />
    </>
  );
}

const useStyles = themed((colors) => ({
  line: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 5 },
  time: { color: colors.muted, fontSize: 12, lineHeight: 19, fontVariant: ['tabular-nums'] },
  text: { flex: 1, color: colors.text, fontSize: 13, lineHeight: 19 },
}));
