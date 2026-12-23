import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useT, type Text as Key } from '@/lib/i18n';
import { FONT, themed, useColors } from '@/lib/theme';
import { Icon, type IconName } from './icon';

/** All rows are this high, so a list knows where each one is without measuring it. */
export const ROW_HEIGHT = 62;
// Bigger system text still has to fit into a row.
const MAX_SCALE = 1.25;

export function Button({ title, onPress, icon, kind = 'plain', busy = false, disabled = false }: {
  title: string; onPress: () => void; icon?: IconName; kind?: 'primary' | 'plain' | 'danger'; busy?: boolean; disabled?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  const color = kind === 'primary' ? colors.onAccent : kind === 'danger' ? colors.danger : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy || disabled }}
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, kind === 'primary' && styles.primary, kind === 'danger' && styles.danger,
        (pressed || disabled) && styles.faded,
      ]}
    >
      {busy ? <ActivityIndicator color={color} /> : icon && <Icon name={icon} color={color} size={20} />}
      <Text style={[styles.buttonText, { color }]} numberOfLines={1}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color }: { icon: IconName; label: string; onPress: () => void; color?: string }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress} style={({ pressed }) => [styles.iconButton, pressed && styles.faded]}>
      <Icon name={icon} color={color ?? colors.accent} />
    </Pressable>
  );
}

export function Row({ icon, title, note, onPress, onMore, moreLabel, progress, chevron = false }: {
  icon: IconName; title: string; note?: string; onPress?: () => void; onMore?: () => void; moreLabel?: string; progress?: number; chevron?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      disabled={!onPress && !onMore}
      onPress={onPress}
      onLongPress={onMore}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Icon name={icon} color={onPress ? colors.accent : colors.muted} size={26} />
      <View style={styles.rowText}>
        <Text style={styles.title} numberOfLines={1} ellipsizeMode="middle" maxFontSizeMultiplier={MAX_SCALE}>{title}</Text>
        {note !== undefined && <Text style={styles.note} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE}>{note}</Text>}
        {progress !== undefined && <Progress value={progress} />}
      </View>
      {onMore && moreLabel && <IconButton icon="more" label={moreLabel} color={colors.muted} onPress={onMore} />}
      {chevron && <Icon name="chevron" color={colors.muted} size={18} />}
    </Pressable>
  );
}

export function Progress({ value }: { value: number }) {
  const styles = useStyles();
  const percent = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return <View style={styles.track}><View style={[styles.bar, { width: `${percent}%` }]} /></View>;
}

/** What stands in the place of a list that is loading, empty or unavailable. */
export function ListMessage({ error, isLoading, text, onRetry }: { error: Key | null; isLoading: boolean; text: string; onRetry: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const t = useT();
  if (isLoading && !error) return <ActivityIndicator color={colors.accent} style={styles.message} />;
  return (
    <View style={styles.message}>
      <Text style={styles.messageText}>{error ? t(error) : text}</Text>
      {error && <Button title={t('Try again')} onPress={onRetry} />}
    </View>
  );
}

const useStyles = themed((colors) => ({
  button: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, minHeight: 48, paddingHorizontal: 18,
    borderWidth: 1, borderColor: colors.line, borderRadius: 6, backgroundColor: colors.panel,
  },
  primary: { borderColor: colors.accent, backgroundColor: colors.accent },
  danger: { borderColor: colors.danger },
  faded: { opacity: 0.5 },
  buttonText: { fontFamily: FONT.bold, fontSize: 16, flexShrink: 1 },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, height: ROW_HEIGHT, paddingHorizontal: 16 },
  rowText: { flex: 1, gap: 3 },
  pressed: { backgroundColor: colors.pressed },
  title: { color: colors.text, fontSize: 16 },
  note: { color: colors.muted, fontSize: 13 },
  track: { height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: colors.line, marginTop: 2 },
  bar: { height: 3, backgroundColor: colors.accent },
  message: { alignItems: 'center', gap: 18, paddingHorizontal: 32, paddingTop: 72 },
  messageText: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
}));
