import { Tabs } from 'expo-router/js-tabs';
import { useT } from '@/lib/i18n';
import { useColors } from '@/lib/theme';

/** The browser has no native tab bar. It is only used to try the screens during development. */
export default function TabsLayout() {
  const t = useT();
  const colors = useColors();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.accent, tabBarStyle: { backgroundColor: colors.sky } }}>
      <Tabs.Screen name="files" options={{ title: t('Files') }} />
      <Tabs.Screen name="torrents" options={{ title: t('Torrents') }} />
      <Tabs.Screen name="manage" options={{ title: t('Manage') }} />
      <Tabs.Screen name="settings" options={{ title: t('Settings') }} />
    </Tabs>
  );
}
