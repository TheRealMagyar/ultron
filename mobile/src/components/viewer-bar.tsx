import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/lib/i18n';
import { FONT } from '@/lib/theme';
import { IconButton } from './ui';

/** The name and the buttons over a picture or a film. */
export function ViewerBar({ title, children }: { title: string; children?: ReactNode }) {
  const t = useT();
  const { top, left, right } = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: top + 4, paddingLeft: left + 8, paddingRight: right + 8 }]}>
      <IconButton icon="close" label={t('Close')} color="#ffffff" onPress={() => router.back()} />
      <Text style={styles.title} numberOfLines={1} ellipsizeMode="middle">{title}</Text>
      {children ?? <View style={styles.space} />}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 4, backgroundColor: 'rgba(0, 0, 0, 0.55)' },
  title: { flex: 1, color: '#ffffff', fontFamily: FONT.medium, fontSize: 16, textAlign: 'center' },
  space: { width: 40 },
});
