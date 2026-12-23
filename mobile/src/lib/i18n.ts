import { getLocales } from 'expo-localization';
import { hungarian } from './hu';
import { readStored, store } from './storage';
import { createStore } from './store';

// The key is always the English text, like on the website. The translations are in hu.ts.
export type Language = 'hu' | 'en';
export type Text = keyof typeof hungarian;
export type Translate = (text: Text, values?: Record<string, string | number>) => string;

const language = createStore<Language>(
  readStored<Language>('language') ?? (getLocales()[0]?.languageCode === 'hu' ? 'hu' : 'en'),
);

export const useLanguage = language.use;
export const getLanguage = language.get;

export function setLanguage(next: Language) {
  store('language', next);
  language.set(next);
}

// Some errors come from the website already translated, so they are not among the texts.
const translator = (chosen: Language): Translate => (text, values) => (
  (chosen === 'hu' ? hungarian[text] ?? text : text).replace(/\{(\w+)\}/g, (match, name: string) => String(values?.[name] ?? match))
);
const translators = { hu: translator('hu'), en: translator('en') };

export const useT = () => translators[language.use()];
/** Outside of components, for messages made at that moment. */
export const t: Translate = (text, values) => translators[language.get()](text, values);

export const countOf = (translate: Translate, count: number) => (count === 1 ? translate('1 item') : translate('{count} items', { count }));

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

export function formatSize(bytes: number): string {
  const unit = Math.min(UNITS.length - 1, bytes < 1 ? 0 : Math.floor(Math.log2(bytes) / 10));
  const value = (bytes / 1024 ** unit).toFixed(unit > 1 ? 1 : 0).replace(/\.0$/, '');
  return `${language.get() === 'hu' ? value.replace('.', ',') : value} ${UNITS[unit]}`;
}

// Making a formatter is slow, so each language gets one.
const formatters: Partial<Record<string, Intl.DateTimeFormat>> = {};

function format(style: 'date' | 'time', date: string) {
  const chosen = language.get();
  const formatter = formatters[`${chosen} ${style}`] ??= new Intl.DateTimeFormat(chosen === 'hu' ? 'hu-HU' : 'en-GB', (
    style === 'date'
      ? { year: 'numeric', month: 'short', day: 'numeric' }
      : { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
  ));
  return formatter.format(new Date(date));
}

export const formatDate = (date: string) => format('date', date);
export const formatTime = (date: string) => format('time', date);
