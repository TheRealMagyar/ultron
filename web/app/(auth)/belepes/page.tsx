import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { getT } from '@/lib/look';
import { currentUser } from '@/lib/session';
import { login } from '../actions';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ uj?: string }> }) {
  if (await currentUser()) redirect('/fajlok');
  const t = await getT();
  return (
    <>
      <h1>{t('Belépés')}</h1>
      {(await searchParams).uj && <p className="message ok">{t('Az új jelszó él, most már beléphetsz vele.')}</p>}
      <ActionForm action={login} submit={t('Belépés')}>
        <label className="field"><span>{t('Felhasználónév')}</span><input type="text" name="username" autoComplete="username" autoCapitalize="none" required autoFocus /></label>
        <label className="field"><span>{t('Jelszó')}</span><input type="password" name="password" autoComplete="current-password" required /></label>
      </ActionForm>
      <nav className="auth-links">
        <Link href="/regisztracio">{t('Regisztráció meghívókóddal')}</Link>
        <Link href="/elfelejtett">{t('Elfelejtett jelszó')}</Link>
      </nav>
    </>
  );
}
