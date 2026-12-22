'use client';
import { useT } from '@/components/language';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useT();
  return (
    <div className="page">
      <h1>{t('Something went wrong')}</h1>
      <p className="hint">{t('One of the server\'s services may be unavailable right now.')}</p>
      <p><button className="btn" onClick={reset}>{t('Try again')}</button></p>
    </div>
  );
}
