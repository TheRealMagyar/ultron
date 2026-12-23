import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton } from '@/components/ui';
import { makeLink, messageOf, readLink, stopLink, type LinkState } from '@/lib/api';
import { formatTime, useT, type Text as Key } from '@/lib/i18n';
import { baseName } from '@/lib/kinds';
import { FONT, themed, useColors } from '@/lib/theme';

const HOUR = 60;
const DAY = 24 * HOUR;
const LIFETIMES: [number | null, Key][] = [
  [HOUR, '1 hour'], [DAY, '1 day'], [7 * DAY, '7 days'], [30 * DAY, '30 days'], [null, 'No limit'],
];

export default function LinkScreen() {
  const styles = useStyles();
  const colors = useColors();
  const t = useT();
  const { top, bottom } = useSafeAreaInsets();
  const { bucket = '', path = '' } = useLocalSearchParams<{ bucket: string; path: string }>();
  const [link, setLink] = useState<LinkState | null>(null);
  const [lifetime, setLifetime] = useState<number | null>(7 * DAY);
  const [error, setError] = useState<Key | null>(null);
  const [isBusy, setBusy] = useState(true);

  async function run(work: () => Promise<LinkState>) {
    setBusy(true);
    setError(null);
    try {
      setLink(await work());
    } catch (problem) {
      setError(messageOf(problem));
    }
    setBusy(false);
  }

  useEffect(() => { void run(() => readLink(bucket, path)); }, [bucket, path]);

  const send = (url: string) => Share.share(Platform.OS === 'ios' ? { url } : { message: url }).catch(() => {});

  return (
    <ScrollView contentContainerStyle={[styles.page, { paddingBottom: bottom + 24 }, Platform.OS !== 'ios' && { paddingTop: top + 12 }]}>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">{t('Public link')}</Text>
        <IconButton icon="close" label={t('Close')} color={colors.muted} onPress={() => router.back()} />
      </View>
      <Text style={styles.note}>{baseName(path)}</Text>
      <Text style={styles.note}>{t('Anyone with the link can view and download this one file, without an account.')}</Text>
      {link === null && isBusy && <ActivityIndicator color={colors.accent} />}
      {error && <Text style={styles.error}>{t(error)}</Text>}
      {link && !link.isPublic && (
        <Text style={styles.note}>{t('This address works only at home, because the website has no internet address set.')}</Text>
      )}
      {link?.exists && (
        <View style={styles.card}>
          <Text style={styles.url} selectable>{link.url ?? t('The link was made in the desktop app, which has its address.')}</Text>
          <Text style={styles.note}>
            {link.expiresAt ? t('Works until {time}', { time: formatTime(link.expiresAt) }) : t('Works until you stop it.')}
          </Text>
        </View>
      )}
      {link && (
        <>
          <Text style={styles.note}>{t('How long should it work?')}</Text>
          <View style={styles.choices}>
            {LIFETIMES.map(([minutes, name]) => (
              <Pressable
                key={name}
                accessibilityRole="radio"
                accessibilityState={{ checked: minutes === lifetime }}
                onPress={() => setLifetime(minutes)}
                style={[styles.choice, minutes === lifetime && styles.chosen]}
              >
                <Text style={[styles.choiceText, minutes === lifetime && { color: colors.accent }]}>{t(name)}</Text>
              </Pressable>
            ))}
          </View>
          {link.url && <Button title={t('Send the link')} icon="share" kind="primary" onPress={() => void send(link.url!)} />}
          <Button
            title={link.url ? t('Change the time') : t('Create a link')}
            icon="link"
            kind={link.url ? 'plain' : 'primary'}
            busy={isBusy}
            onPress={() => void run(() => makeLink(bucket, path, lifetime))}
          />
          {link.exists && (
            <Button title={t('Stop the link')} icon="trash" kind="danger" disabled={isBusy} onPress={() => void run(() => stopLink(bucket, path))} />
          )}
        </>
      )}
    </ScrollView>
  );
}

const useStyles = themed((colors) => ({
  page: { padding: 20, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontFamily: FONT.bold, fontSize: 28 },
  note: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  error: { color: colors.danger, fontSize: 15 },
  card: { gap: 8, padding: 14, borderWidth: 1, borderColor: colors.line, borderRadius: 18, backgroundColor: colors.panel },
  url: { color: colors.text, fontSize: 15 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  choice: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 15, borderWidth: 1, borderColor: colors.line, borderRadius: 21 },
  chosen: { borderColor: colors.accent, backgroundColor: colors.tint },
  choiceText: { color: colors.text, fontFamily: FONT.medium, fontSize: 15 },
}));
