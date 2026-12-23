import { GlassView } from 'expo-glass-effect';
import { View, type ViewProps } from 'react-native';
import { HAS_GLASS } from '@/lib/glass';
import { useColors } from '@/lib/theme';

/** A raised surface over a picture: Liquid Glass where the system has it. Meant for one or two on a screen, not for rows. */
export function Panel({ style, children }: Pick<ViewProps, 'style' | 'children'>) {
  const colors = useColors();
  const shape = { borderRadius: 26, padding: 20 } as const;
  if (HAS_GLASS) return <GlassView glassEffectStyle="regular" colorScheme="dark" style={[shape, style]}>{children}</GlassView>;
  return <View style={[shape, { backgroundColor: `${colors.solid}e0`, borderWidth: 1, borderColor: colors.line }, style]}>{children}</View>;
}
