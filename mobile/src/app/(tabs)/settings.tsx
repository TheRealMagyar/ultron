import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/icon';
import { Planet } from '@/components/planet';
import { Sky, Title } from '@/components/sky';
import { Button } from '@/components/ui';
import { signOut } from '@/lib/api';
import { setLanguage, useLanguage, useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { FONT, setTheme, themed, useColors, useTheme } from '@/lib/theme';
import { useTransfers } from '@/lib/transfers';

function Choice<Value extends string>({ title, options, value, onChange }: {
  title: string; options: [Value, string][]; value: Value; onChange: (value: Value) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">{title}</Text>
      <View style={styles.card}>
        {options.map(([option, name]) => (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: option === value }}
            onPress={() => onChange(option)}
            style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.pressed }]}
          >
            <Text style={styles.optionText}>{name}</Text>
            {option === value && <Icon name="check" color={colors.accent} />}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const styles = useStyles();
  const t = useT();
  const { top } = useSafeAreaInsets();
  const session = useSession();
  const language = useLanguage();
  const theme = useTheme();
  const isBusy = useTransfers().some(({ state }) => state === 'running' || state === 'waiting');
  if (!session) return null;

  const leave = () => Alert.alert(
    t('Sign out?'),
    isBusy ? t('The running uploads and downloads will stop.') : undefined,
    [{ text: t('Cancel'), style: 'cancel' }, { text: t('Sign out'), style: 'destructive', onPress: () => void signOut() }],
  );

  return (
    <ScrollView contentContainerStyle={[styles.page, { paddingTop: top }]}>
      <Sky />
      <Title text={t('Settings')} />
      <View style={styles.section}>
        <Text style={styles.heading} accessibilityRole="header">{t('Account')}</Text>
        <View style={[styles.card, styles.account]}>
          <Planet name={session.user.username} size={76} />
          <View style={styles.who}>
            <Text style={styles.name}>{session.user.username}</Text>
            <Text style={styles.note}>{session.user.rank}</Text>
            <Text style={styles.note} numberOfLines={1}>{session.server.replace(/^https?:\/\//, '')}</Text>
          </View>
        </View>
      </View>
      <Choice title={t('Appearance')} value={theme} onChange={setTheme} options={[['extra', t('Extra dark')], ['dark', t('Dark')]]} />
      <Choice title={t('Language')} value={language} onChange={setLanguage} options={[['hu', 'Magyar'], ['en', 'English']]} />
      <View style={styles.section}><Button title={t('Sign out')} icon="logout" kind="danger" onPress={leave} /></View>
    </ScrollView>
  );
}

const useStyles = themed((colors) => ({
  page: { paddingBottom: 24, gap: 24 },
  section: { gap: 9, marginHorizontal: 14 },
  heading: { color: colors.muted, fontFamily: FONT.medium, fontSize: 14, marginLeft: 10 },
  card: { borderRadius: 20, backgroundColor: colors.solid, overflow: 'hidden' },
  account: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  who: { flex: 1, gap: 2 },
  name: { color: colors.text, fontFamily: FONT.bold, fontSize: 20 },
  note: { color: colors.muted, fontSize: 14 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 54, paddingHorizontal: 16 },
  optionText: { color: colors.text, fontSize: 16 },
}));
