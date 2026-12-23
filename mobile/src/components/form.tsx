import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Switch, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/lib/i18n';
import { FONT, themed, useColors } from '@/lib/theme';
import { IconButton } from './ui';

/** The parts of the windows that open over the app. */
export function Sheet({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const styles = useStyles();
  const colors = useColors();
  const t = useT();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.page, { paddingBottom: bottom + 24 }, Platform.OS !== 'ios' && { paddingTop: top + 12 }]}
    >
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
        <IconButton icon="close" label={t('Close')} color={colors.muted} onPress={() => router.back()} />
      </View>
      {note !== undefined && <Text style={styles.note}>{note}</Text>}
      {children}
    </ScrollView>
  );
}

export function Field({ label, ...input }: { label: string } & Pick<TextInputProps, 'value' | 'onChangeText' | 'keyboardType' | 'placeholder' | 'maxLength' | 'multiline' | 'autoCapitalize' | 'autoCorrect'>) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.part}>
      <Text style={styles.label}>{label}</Text>
      <TextInput {...input} accessibilityLabel={label} style={[styles.input, input.multiline && styles.tall]} placeholderTextColor={colors.muted} selectionColor={colors.accent} keyboardAppearance="dark" />
    </View>
  );
}

export function Pills<Value extends string | number>({ label, options, value, onChange }: {
  label: string; options: (readonly [Value, string])[]; value: Value; onChange: (value: Value) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.part}>
      {label !== '' && <Text style={styles.label}>{label}</Text>}
      <View style={styles.choices}>
        {options.map(([option, name]) => (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: option === value }}
            onPress={() => onChange(option)}
            style={[styles.choice, option === value && styles.chosen]}
          >
            <Text style={[styles.choiceText, option === value && { color: colors.accent }]}>{name}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function Toggle({ label, note, value, onChange, disabled = false }: {
  label: string; note?: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={[styles.toggle, disabled && { opacity: 0.5 }]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleText}>{label}</Text>
        {note !== undefined && <Text style={styles.small}>{note}</Text>}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: colors.accent, false: colors.line }} />
    </View>
  );
}

const useStyles = themed((colors) => ({
  page: { padding: 20, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flex: 1, color: colors.text, fontFamily: FONT.bold, fontSize: 28 },
  note: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  part: { gap: 8 },
  label: { color: colors.muted, fontFamily: FONT.medium, fontSize: 14 },
  input: { minHeight: 50, paddingHorizontal: 15, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.field, color: colors.text, fontSize: 16 },
  tall: { maxHeight: 220, paddingVertical: 13 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  choice: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 15, borderWidth: 1, borderColor: colors.line, borderRadius: 21 },
  chosen: { borderColor: colors.accent, backgroundColor: colors.tint },
  choiceText: { color: colors.text, fontFamily: FONT.medium, fontSize: 15 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  toggleText: { color: colors.text, fontSize: 16 },
  small: { color: colors.muted, fontSize: 13 },
}));
