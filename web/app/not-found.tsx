import Link from 'next/link';
import { getT } from '@/lib/look';

export default async function NotFound() {
  const t = await getT();
  return (
    <main className="auth"><section className="card">
      <h1>{t('Itt nincs semmi')}</h1>
      <p className="hint">{t('Ez az oldal nem létezik, vagy nincs hozzá jogod.')}</p>
      <Link className="btn" href="/fajlok">{t('Vissza a fájlokhoz')}</Link>
    </section></main>
  );
}
