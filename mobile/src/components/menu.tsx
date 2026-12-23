import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/lib/i18n';
import { FONT, themed, useColors } from '@/lib/theme';
import { Icon } from './icon';
import type { MenuProps } from './menu-types';

/** A menu from the bottom of the screen. */
export function Menu({ title, items, onClose }: MenuProps) {
  const styles = useStyles();
  const colors = useColors();
  const t = useT();
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <Pressable style={styles.shade} accessibilityLabel={t('Close')} onPress={onClose} />
      <View style={[styles.menu, { paddingBottom: bottom + 10 }]}>
        <Text style={styles.menuTitle} numberOfLines={2} ellipsizeMode="middle">{title}</Text>
        {items.map((item) => (
          <Pressable key={item.title} accessibilityRole="button" onPress={item.onPress} style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}>
            <Icon name={item.icon} color={item.danger ? colors.danger : colors.accent} />
            <Text style={[styles.menuText, item.danger && { color: colors.danger }]}>{item.title}</Text>
          </Pressable>
        ))}
      </View>
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  shade: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  menu: { backgroundColor: colors.solid, borderTopWidth: 1, borderColor: colors.line, borderTopLeftRadius: 14, borderTopRightRadius: 14, paddingTop: 16 },
  menuTitle: { color: colors.muted, fontSize: 14, paddingHorizontal: 20, paddingBottom: 8 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54, paddingHorizontal: 20 },
  menuText: { color: colors.text, fontFamily: FONT.medium, fontSize: 17 },
  pressed: { backgroundColor: colors.pressed },
}));
