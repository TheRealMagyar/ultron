import { Stack } from 'expo-router';
import { View } from 'react-native';
import { HAS_GLASS } from '@/lib/glass';
import { useT } from '@/lib/i18n';
import { FONT, useColors } from '@/lib/theme';
import { TransferBar } from './transfer-bar';

/** The native navigation of a tab: swiping back and the animations do not run in JavaScript. */
export function ListStack() {
  const colors = useColors();
  const t = useT();
  return (
    <View style={{ flex: 1, backgroundColor: colors.sky }}>
      <Stack
        screenOptions={{
          // On iOS 26 the list goes on under the header, and its buttons are Liquid Glass.
          headerTransparent: HAS_GLASS,
          headerStyle: HAS_GLASS ? undefined : { backgroundColor: colors.sky },
          headerTintColor: colors.accent,
          headerTitleStyle: { color: colors.text, fontFamily: FONT.bold, fontSize: 19 },
          headerBackTitle: t('Back'),
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.sky },
        }}
      />
      {!HAS_GLASS && <TransferBar />}
    </View>
  );
}
