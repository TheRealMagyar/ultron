import 'server-only';
import { cookies } from 'next/headers';
import { translator, type Language } from './i18n';

// Nyelv és megjelenés: sütiben, hogy már az első kép is a választott legyen.
// Alapból angol és extra sötét.
export async function getLook() {
  const store = await cookies();
  const language: Language = store.get('lang')?.value === 'hu' ? 'hu' : 'en';
  const theme = store.get('theme')?.value === 'dark' ? 'dark' : 'extra';
  const planet = store.get('planet')?.value === 'mars' ? 'mars' : 'earth';
  return { language, theme, planet } as const;
}

export async function getT() {
  return translator((await getLook()).language);
}
