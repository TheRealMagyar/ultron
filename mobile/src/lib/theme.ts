import { Platform, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';
import { readStored, store } from './storage';
import { createStore } from './store';

// The colours of the desktop app and the website. Extra dark is fully black, where an OLED screen uses no power.
const dark = {
  sky: '#080d22', panel: '#101834', solid: '#121b3a', field: '#060a1c', pressed: '#1b2547',
  line: '#232f57', text: '#eaf0ff', muted: '#a0aed2', accent: '#74e4ff', onAccent: '#08182a',
  tint: '#152c43', success: '#58f0a7', danger: '#ff8d97',
};
const extra: Colors = {
  ...dark, sky: '#000000', panel: '#07090f', solid: '#0c1018', field: '#05070b', pressed: '#141923',
  line: '#1d232e', muted: '#929eb5', tint: '#0d2028',
};

export type Colors = typeof dark;
export type Theme = 'dark' | 'extra';
const COLORS: Record<Theme, Colors> = { dark, extra };

const theme = createStore<Theme>(readStored<Theme>('theme') ?? 'extra');

export const useTheme = theme.use;
export const useColors = () => COLORS[theme.use()];

export function setTheme(next: Theme) {
  store('theme', next);
  theme.set(next);
}

/** Styles that depend on the colours. Each theme is worked out once. */
export function themed<Styles extends Record<string, ViewStyle | TextStyle>>(make: (colors: Colors) => Styles) {
  const made: Partial<Record<Theme, Styles>> = {};
  return () => {
    const chosen = theme.use();
    return made[chosen] ??= StyleSheet.create(make(COLORS[chosen])) as Styles;
  };
}

/** The colour of each kind of thing, from the logo. */
export const TINTS = {
  folder: '#74e4ff', storage: '#74e4ff', image: '#ff8cc6', video: '#ffb27c', audio: '#b99cff', file: '#8fb1ff', torrent: '#5fe6a8',
  user: '#74e4ff', people: '#74e4ff', rank: '#b99cff', key: '#ffd27c', share: '#5fe6a8', link: '#8fb1ff', list: '#ff8cc6', power: '#ff8d97', database: '#ffb27c', projects: '#74e4ff',
};

// iOS knows a font by the name inside it, Android and the browser by the name of its file.
export const FONT = Platform.OS === 'ios'
  ? { medium: 'ChakraPetch-Medium', bold: 'ChakraPetch-SemiBold' }
  : { medium: 'ChakraPetch_500Medium', bold: 'ChakraPetch_600SemiBold' };
