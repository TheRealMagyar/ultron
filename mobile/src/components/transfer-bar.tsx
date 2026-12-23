import { Text, View } from 'react-native';
import { formatSize, useT } from '@/lib/i18n';
import { FONT, themed, useColors } from '@/lib/theme';
import { cancelTransfer, useTransfers } from '@/lib/transfers';
import { Icon } from './icon';
import { IconButton, Progress } from './ui';

/** The one to show: what is running, then what went wrong, then what has something to say. */
export function useShownTransfer() {
  const transfers = useTransfers();
  return transfers.find(({ state }) => state === 'running')
    ?? transfers.find(({ state }) => state === 'failed')
    ?? transfers.find(({ state, note }) => state === 'done' && note !== '')
    ?? null;
}

/** The running upload or download. "isFloating" is for the place above the Liquid Glass tab bar, which is only one line high. */
export function TransferBar({ isFloating = false }: { isFloating?: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  const t = useT();
  const waiting = useTransfers().filter((item) => item.state === 'waiting').length;
  const item = useShownTransfer();
  if (!item) return null;

  const isRunning = item.state === 'running';
  const color = item.state === 'failed' ? colors.danger : colors.muted;
  const note = isRunning
    ? [`${formatSize(item.done)} / ${formatSize(item.size)}`, waiting > 0 && t('{count} more waiting', { count: waiting })].filter(Boolean).join(' · ')
    : item.note;
  return (
    <View style={[styles.bar, !isFloating && styles.docked]} accessibilityLiveRegion="polite">
      <Icon name={item.kind} color={item.state === 'failed' ? colors.danger : colors.accent} size={isFloating ? 20 : 24} />
      <View style={styles.text}>
        {!(isFloating && note && !isRunning) && <Text style={styles.name} numberOfLines={1} ellipsizeMode="middle" maxFontSizeMultiplier={1.1}>{item.name}</Text>}
        {!(isFloating && isRunning) && <Text style={[styles.note, { color }]} numberOfLines={2} maxFontSizeMultiplier={1.1}>{note}</Text>}
        {isRunning && <Progress value={item.size ? item.done / item.size : 0} />}
      </View>
      <IconButton icon="close" label={isRunning ? t('Cancel') : t('Close')} color={colors.muted} onPress={() => cancelTransfer(item.id)} />
    </View>
  );
}

const useStyles = themed((colors) => ({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingRight: 8, paddingVertical: 4 },
  docked: { paddingVertical: 9, backgroundColor: colors.solid, borderTopWidth: 1, borderColor: colors.line },
  text: { flex: 1, gap: 2 },
  name: { color: colors.text, fontFamily: FONT.medium, fontSize: 15 },
  note: { fontSize: 13 },
}));
