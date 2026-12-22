import type { Metadata } from 'next';
import { Converter } from '@/components/converter';
import { getT } from '@/lib/look';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())('Converter') };
}

export default async function ConverterPage() {
  const t = await getT();
  return (
    <div className="page">
      <header className="page-head"><h1>{t('Converter')}</h1></header>
      <Converter />
    </div>
  );
}
