import { Image } from 'expo-image';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { refreshUser } from '@/lib/api';
import '@/lib/fonts';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { cancelAll, cleanUp } from '@/lib/transfers';
import { forgetAll } from '@/lib/use-load';

// Pictures stay on the disk, so that seeing one again needs no data. The memory is limited, because one photo can take 50 MB.
Image.configureCache({ maxDiskSize: 400 * 1024 ** 2, maxMemoryCost: 96 * 1024 ** 2 });
cleanUp();

export default function RootLayout() {
  const colors = useColors();
  const session = useSession();
  const token = session?.token;

  useEffect(() => {
    if (token) {
      void refreshUser().catch(() => {});
      return;
    }
    // Nothing of the previous person may stay on the phone.
    cancelAll();
    forgetAll();
    void Image.clearMemoryCache();
    void Image.clearDiskCache();
  }, [token]);

  return (
    <ThemeProvider value={{
      ...DarkTheme,
      colors: { ...DarkTheme.colors, primary: colors.accent, background: colors.sky, card: colors.sky, text: colors.text, border: colors.line },
    }}
    >
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.sky } }}>
        <Stack.Protected guard={!session} redirectTo="/files">
          <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={!!session} redirectTo="/sign-in">
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="pictures" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="player" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="link" options={{ presentation: 'modal' }} />
          <Stack.Protected guard={!!session?.user.admin} redirectTo="/files">
            <Stack.Screen name="share" options={{ presentation: 'modal' }} />
            <Stack.Screen name="invite" options={{ presentation: 'modal' }} />
            <Stack.Screen name="rank" options={{ presentation: 'modal' }} />
            <Stack.Screen name="row" options={{ presentation: 'modal' }} />
          </Stack.Protected>
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}
