import 'server-only';
import { cookies, headers } from 'next/headers';
import { translator, type Language } from './i18n';

// Language and appearance are in cookies, so that the first paint already uses the chosen ones.
// English and extra dark by default.
export async function getLook() {
  const store = await cookies();
  // The phone app has no cookies and says its language in a header.
  const chosen = store.get('lang')?.value ?? (await headers()).get('x-ultron-language');
  const language: Language = chosen === 'hu' ? 'hu' : 'en';
  const theme = store.get('theme')?.value === 'dark' ? 'dark' : 'extra';
  const planet = store.get('planet')?.value === 'mars' ? 'mars' : 'earth';
  return { language, theme, planet } as const;
}

export async function getT() {
  return translator((await getLook()).language);
}
