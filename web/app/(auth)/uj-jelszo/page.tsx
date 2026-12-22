import Link from 'next/link';
import { ActionForm } from '@/components/action-form';
import { getT } from '@/lib/look';
import { choosePassword } from '../actions';

export default async function NewPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const t = await getT();
  const { token } = await searchParams;
  return (
    <>
      <h1>{t('Új jelszó')}</h1>
      <ActionForm action={choosePassword} submit={t('Jelszó mentése')}>
        <input type="hidden" name="token" value={typeof token === 'string' ? token : ''} />
        <label className="field"><span>{t('Új jelszó')}</span><input type="password" name="password" autoComplete="new-password" minLength={10} required /></label>
        <label className="field"><span>{t('Új jelszó még egyszer')}</span><input type="password" name="again" autoComplete="new-password" required /></label>
      </ActionForm>
      <nav className="auth-links"><Link href="/elfelejtett">{t('Új link kérése')}</Link></nav>
    </>
  );
}
