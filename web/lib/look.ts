import 'server-only';
import { cookies } from 'next/headers';
import { translator, type Language } from './i18n';

// Nyelv és megjelenés: sütiben, hogy már az első kép is a választott legyen.
export async function getLook() {
  const store = await cookies();
  const language: Language = store.get('lang')?.value === 'en' ? 'en' : 'hu';
  const theme = store.get('theme')?.value === 'extra' ? 'extra' : 'dark';
  const planet = store.get('planet')?.value === 'mars' ? 'mars' : 'earth';
  return { language, theme, planet } as const;
}

export async function getT() {
  return translator((await getLook()).language);
}
