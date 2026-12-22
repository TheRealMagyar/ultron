import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { getT } from '@/lib/look';
import { currentUser } from '@/lib/session';
import { signUp } from '../actions';

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  if (await currentUser()) redirect('/files');
  const t = await getT();
  const { code } = await searchParams;
  return (
    <>
      <h1>{t('Regisztráció')}</h1>
      <ActionForm action={signUp} submit={t('Regisztráció')}>
        <label className="field"><span>{t('Meghívókód')}</span><input type="text" name="code" autoComplete="off" defaultValue={typeof code === 'string' ? code : ''} required /></label>
        <label className="field"><span>{t('Felhasználónév')}</span><input type="text" name="username" autoComplete="username" autoCapitalize="none" minLength={3} maxLength={32} required /></label>
        <label className="field"><span>{t('Jelszó')}</span><input type="password" name="password" autoComplete="new-password" minLength={10} required /></label>
        <label className="field"><span>{t('Jelszó még egyszer')}</span><input type="password" name="again" autoComplete="new-password" required /></label>
        <label className="field"><span>{t('E-mail-cím (nem kötelező, elfelejtett jelszóhoz kell)')}</span><input type="email" name="email" autoComplete="email" /></label>
      </ActionForm>
      <nav className="auth-links"><Link href="/login">{t('Már van fiókom')}</Link></nav>
    </>
  );
}
