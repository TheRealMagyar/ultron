import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Cell } from '@/lib/databases';
import { themed } from '@/lib/theme';

const SHOWN = 6;

/** A row of a table as a card: on a phone the names and the values fit better under each other than in columns. */
export const Cells = memo(function Cells({ names, values, onPress }: { names: string[]; values: Cell[]; onPress?: () => void }) {
  const styles = useStyles();
  return (
    <Pressable accessibilityRole={onPress ? 'button' : 'text'} disabled={!onPress} onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      {names.slice(0, onPress ? SHOWN : names.length).map((name, index) => (
        <View key={index} style={styles.line}>
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
          <Text style={[styles.value, values[index] === null && styles.empty]} numberOfLines={onPress ? 1 : 4}>{values[index] ?? 'NULL'}</Text>
        </View>
      ))}
      {onPress && names.length > SHOWN && <Text style={styles.name}>+{names.length - SHOWN}</Text>}
    </Pressable>
  );
});

const useStyles = themed((colors) => ({
  card: { gap: 5, marginHorizontal: 14, marginBottom: 10, paddingHorizontal: 16, paddingVertical: 13, borderRadius: 18, backgroundColor: colors.solid },
  pressed: { backgroundColor: colors.pressed },
  line: { flexDirection: 'row', gap: 12 },
  name: { width: 104, color: colors.muted, fontSize: 14 },
  value: { flex: 1, color: colors.text, fontSize: 14 },
  empty: { color: colors.muted, fontStyle: 'italic' },
}));
