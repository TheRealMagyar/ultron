// The key is always the English text. The Hungarian translations are in hu/.
import activity from './hu/activity';
import admin from './hu/admin';
import auth from './hu/auth';
import converter from './hu/converter';
import files from './hu/files';
import server from './hu/server';

export type Language = 'hu' | 'en';
export type Values = Record<string, string | number>;
export type Translate = (text: string, values?: Values) => string;

const hungarian: Record<string, string> = { ...auth, ...files, ...converter, ...admin, ...activity, ...server };

export function translator(language: Language): Translate {
  return (text, values) => (language === 'hu' ? hungarian[text] ?? text : text)
    .replace(/\{(\w+)\}/g, (match, name: string) => String(values?.[name] ?? match));
}

export const locale = (language: Language) => (language === 'en' ? 'en-GB' : 'hu-HU');

export function formatSize(bytes: number, language: Language): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toLocaleString(locale(language), { maximumFractionDigits: unit > 1 ? 1 : 0 })} ${units[unit]}`;
}

export function formatDate(date: Date | string, language: Language): string {
  return new Date(date).toLocaleString(locale(language), {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Budapest',
  });
}
