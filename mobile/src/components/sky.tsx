import { Image } from 'expo-image';
import { Text, useWindowDimensions, View } from 'react-native';
import { FONT, themed } from '@/lib/theme';

/** The height of a title with one line under it. Lists need it to know where their rows are. */
export const TITLE_HEIGHT = 96;
// The bars and the pull to refresh uncover the part above the list too.
const ABOVE = 160;

/** Stars and a nebula at the top of a list. They scroll away with it, so nothing has to be redrawn behind the rows. */
export function Sky() {
  const { width } = useWindowDimensions();
  const shown = Math.min(width, 700);
  return (
    <Image
      source={require('../../assets/sky.webp')}
      style={{ position: 'absolute', top: -ABOVE, left: 0, right: 0, height: shown * 1.15 }}
      contentFit="cover"
      contentPosition="top"
      pointerEvents="none"
      accessible={false}
    />
  );
}

export function Title({ text, note }: { text: string; note?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.title}>
      <Text style={styles.text} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>{text}</Text>
      {note !== undefined && <Text style={styles.note} numberOfLines={1} maxFontSizeMultiplier={1.15}>{note}</Text>}
    </View>
  );
}

const useStyles = themed((colors) => ({
  title: { height: TITLE_HEIGHT, paddingHorizontal: 20, justifyContent: 'center', gap: 2 },
  text: { color: colors.text, fontFamily: FONT.bold, fontSize: 36 },
  note: { color: colors.muted, fontSize: 15 },
}));
