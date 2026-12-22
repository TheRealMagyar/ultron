'use client';
import { useT } from '@/components/language';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useT();
  return (
    <div className="page">
      <h1>{t('Valami nem sikerült')}</h1>
      <p className="hint">{t('Lehet, hogy a szerver egyik szolgáltatása éppen nem érhető el.')}</p>
      <p><button className="btn" onClick={reset}>{t('Újra')}</button></p>
    </div>
  );
}
