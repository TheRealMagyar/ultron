import Link from 'next/link';
import { getT } from '@/lib/look';

export default async function NotFound() {
  const t = await getT();
  return (
    <main className="auth"><section className="card">
      <h1>{t('Nothing here')}</h1>
      <p className="hint">{t('This page does not exist, or you have no access to it.')}</p>
      <Link className="btn" href="/files">{t('Back to files')}</Link>
    </section></main>
  );
}
