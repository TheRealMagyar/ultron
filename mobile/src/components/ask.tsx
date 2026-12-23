import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useT } from '@/lib/i18n';
import { FONT, themed, useColors } from '@/lib/theme';
import { Button } from './ui';

/** Asks for one line of text. Only iOS has this in the system, so both use this one. */
export function Ask({ title, note, button, initial = '', onSubmit, onClose, ...input }: {
  title: string; note?: string; button: string; initial?: string; onSubmit: (text: string) => void; onClose: () => void;
} & Pick<TextInputProps, 'placeholder' | 'keyboardType'>) {
  const styles = useStyles();
  const colors = useColors();
  const t = useT();
  const [text, setText] = useState(initial);
  const submit = () => {
    onClose();
    // iOS shows a message only after this window has closed.
    setTimeout(() => onSubmit(text.trim()), 400);
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.page}>
        <Pressable style={styles.shade} accessibilityLabel={t('Close')} onPress={onClose} />
        <View style={styles.window}>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          {note && <Text style={styles.note}>{note}</Text>}
          <TextInput
            {...input}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            value={text}
            onChangeText={setText}
            onSubmitEditing={submit}
            placeholderTextColor={colors.muted}
            selectionColor={colors.accent}
            keyboardAppearance="dark"
            style={styles.input}
            accessibilityLabel={title}
          />
          <View style={styles.buttons}>
            <View style={{ flex: 1 }}><Button title={t('Cancel')} onPress={onClose} /></View>
            <View style={{ flex: 1 }}><Button title={button} kind="primary" onPress={submit} /></View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  page: { flex: 1, justifyContent: 'center', padding: 20 },
  shade: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0, 0, 0, 0.7)' },
  window: { gap: 14, width: '100%', maxWidth: 440, alignSelf: 'center', padding: 20, borderRadius: 26, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.solid },
  title: { color: colors.text, fontFamily: FONT.bold, fontSize: 20 },
  note: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  input: { minHeight: 50, paddingHorizontal: 15, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.field, color: colors.text, fontSize: 16 },
  buttons: { flexDirection: 'row', gap: 10 },
}));
