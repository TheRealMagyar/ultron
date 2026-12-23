import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useT, type Text as Key } from '@/lib/i18n';
import { sourceOf } from '@/lib/api';
import { FONT, themed, TINTS, useColors } from '@/lib/theme';
import { Icon, type IconName } from './icon';

/** All rows are this high, so a list knows where each one is without measuring it. */
export const ROW_HEIGHT = 68;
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

/** The tinted square in front of a name. A picture covers it once its small version has arrived. */
export function Badge({ icon, size, picture }: { icon: keyof typeof TINTS; size: number; picture?: string }) {
  const shape = { width: size, height: size, borderRadius: Math.min(18, size * 0.27) };
  return (
    <View style={[shape, { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: `${TINTS[icon]}24` }]}>
      <Icon name={icon} color={TINTS[icon]} size={size * 0.56} />
      {picture !== undefined && (
        <Image source={sourceOf(picture)} style={[shape, { position: 'absolute' }]} contentFit="cover" cachePolicy="disk" recyclingKey={picture} transition={120} accessible={false} />
      )}
    </View>
  );
}

/** A row of a list. The first and the last one round the card that the rows make together. */
export function Row({ icon, picture, title, note, onPress, onMore, moreLabel, progress, chevron = false, isFirst = false, isLast = false }: {
  icon: keyof typeof TINTS; picture?: string; isFirst?: boolean; isLast?: boolean; title: string; note?: string; onPress?: () => void; onMore?: () => void; moreLabel?: string; progress?: number; chevron?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      disabled={!onPress && !onMore}
      onPress={onPress}
      onLongPress={onMore}
      style={({ pressed }) => [styles.row, isFirst && styles.first, isLast && styles.last, pressed && styles.pressed, !onPress && styles.off]}
    >
      <Badge icon={icon} size={46} picture={picture} />
      <View style={styles.rowText}>
        <Text style={styles.title} numberOfLines={1} ellipsizeMode="middle" maxFontSizeMultiplier={MAX_SCALE}>{title}</Text>
        {note !== undefined && <Text style={styles.note} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE}>{note}</Text>}
        {progress !== undefined && <Progress value={progress} />}
      </View>
      {onMore && moreLabel && <IconButton icon="more" label={moreLabel} color={colors.muted} onPress={onMore} />}
      {chevron && <Icon name="chevron" color={colors.muted} size={18} />}
      {!isLast && <View style={styles.divider} />}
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
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, minHeight: 52, paddingHorizontal: 20,
    borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.panel,
  },
  primary: { borderWidth: 0, backgroundColor: colors.accent, experimental_backgroundImage: `linear-gradient(100deg, ${colors.accent}, #8b9dff)` },
  danger: { borderColor: colors.danger },
  faded: { opacity: 0.5 },
  buttonText: { fontFamily: FONT.bold, fontSize: 16, flexShrink: 1 },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 13, height: ROW_HEIGHT, marginHorizontal: 14, paddingLeft: 11, paddingRight: 8,
    backgroundColor: colors.solid,
  },
  first: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  last: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  off: { opacity: 0.55 },
  divider: { position: 'absolute', left: 70, right: 0, bottom: 0, height: 1, backgroundColor: colors.line, opacity: 0.6 },
  rowText: { flex: 1, gap: 3 },
  pressed: { backgroundColor: colors.pressed },
  title: { color: colors.text, fontSize: 16, fontWeight: '500' },
  note: { color: colors.muted, fontSize: 13 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: colors.line, marginTop: 2 },
  bar: { height: 4, borderRadius: 2, backgroundColor: colors.accent },
  message: { alignItems: 'center', gap: 18, paddingHorizontal: 32, paddingTop: 72 },
  messageText: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
}));
