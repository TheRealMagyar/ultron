import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Panel } from '@/components/panel';
import { Button } from '@/components/ui';
import { cleanAddress } from '@/lib/address';
import { ApiError, checkServer, messageOf, sendCode, signIn } from '@/lib/api';
import { useT, type Text as Key } from '@/lib/i18n';
import { lastServer, rememberServer, setSession } from '@/lib/session';
import { FONT, themed, useColors } from '@/lib/theme';

function Field({ label, ...props }: TextInputProps & { label: string; ref?: React.Ref<TextInputInstance> }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardAppearance="dark"
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        style={styles.input}
        {...props}
      />
    </View>
  );
}

export default function SignInScreen() {
  const styles = useStyles();
  const t = useT();
  const { top, bottom } = useSafeAreaInsets();
  const [address, setAddress] = useState(() => lastServer().replace(/^https:\/\//, ''));
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  // Set while the server waits for the code of two-factor sign-in.
  const [pending, setPending] = useState<{ server: string; login: string } | null>(null);
  const [error, setError] = useState<Key | null>(null);
  const [isBusy, setBusy] = useState(false);
  const usernameField = useRef<TextInputInstance>(null);
  const passwordField = useRef<TextInputInstance>(null);

  async function run(work: () => Promise<void>) {
    if (isBusy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (problem) {
      setError(messageOf(problem));
      if (problem instanceof ApiError && problem.code === 'expired') back();
    }
    setBusy(false);
  }

  function back() {
    setPending(null);
    setCode('');
  }

  const start = () => run(async () => {
    const server = cleanAddress(address);
    if (!server) {
      setError('Enter the address of the website, for example cloud.example.com or 192.168.1.20.');
      return;
    }
    await checkServer(server);
    rememberServer(server);
    const result = await signIn(server, username.trim(), password);
    setPassword('');
    if ('login' in result) setPending({ server, login: result.login });
    else setSession({ server, token: result.token, user: result.user });
  });

  const finish = () => run(async () => {
    const { token, user } = await sendCode(pending!.server, pending!.login, code);
    setSession({ server: pending!.server, token, user });
  });

  return (
    <View style={styles.screen}>
      <Image source={require('../../assets/earth.jpg')} style={styles.earth} contentFit="cover" contentPosition="bottom" accessible={false} />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.page, { paddingTop: top + 40, paddingBottom: bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
        >
          <Image source={require('../../assets/splash.png')} style={styles.logo} accessible={false} />
          <Text style={styles.title} accessibilityRole="header">Ultron</Text>
          <Text style={styles.motto}>{t('Your own cloud')}</Text>
          <Panel style={styles.form}>
            {pending ? (
              <>
                <Text style={styles.hint}>
                  {t('Enter the 6-digit code from your authenticator app. If you do not have it, enter a recovery code.')}
                </Text>
                <Field
                  key="code" testID="code" label={t('Code')} value={code} onChangeText={setCode} autoFocus
                  textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={40} returnKeyType="go" onSubmitEditing={finish}
                />
              </>
            ) : (
              <>
                <Field
                  key="address" testID="address" label={t('Address of the website')} value={address} onChangeText={setAddress} placeholder="cloud.example.com"
                  keyboardType="url" textContentType="URL" returnKeyType="next" onSubmitEditing={() => usernameField.current?.focus()}
                />
                <Field
                  key="username" testID="username" ref={usernameField} label={t('Username')} value={username} onChangeText={setUsername}
                  textContentType="username" autoComplete="username" returnKeyType="next" onSubmitEditing={() => passwordField.current?.focus()}
                />
                <Field
                  key="password" testID="password" ref={passwordField} label={t('Password')} value={password} onChangeText={setPassword} secureTextEntry
                  textContentType="password" autoComplete="current-password" returnKeyType="go" onSubmitEditing={start}
                />
              </>
            )}
            {error && <Text style={styles.error} accessibilityLiveRegion="assertive">{t(error)}</Text>}
            <Button
              title={t('Sign in')} kind="primary" busy={isBusy} onPress={pending ? finish : start}
              disabled={pending ? !code.trim() : !address.trim() || !username.trim() || !password}
            />
            {pending && <Button title={t('Back')} onPress={back} />}
          </Panel>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1 },
  earth: { position: 'absolute', left: 0, right: 0, bottom: 0, top: 0 },
  page: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24 },
  logo: { width: 124, height: 124 },
  title: { color: colors.text, fontFamily: FONT.bold, fontSize: 44, letterSpacing: 1, marginTop: 4 },
  motto: { color: colors.muted, fontSize: 16, marginBottom: 28 },
  form: { width: '100%', maxWidth: 440, gap: 16 },
  field: { gap: 6 },
  label: { color: colors.text, fontFamily: FONT.medium, fontSize: 14 },
  input: {
    height: 50, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line, borderRadius: 14,
    backgroundColor: colors.field, color: colors.text, fontSize: 17,
  },
  hint: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  error: { color: colors.danger, fontSize: 15, lineHeight: 21 },
}));
