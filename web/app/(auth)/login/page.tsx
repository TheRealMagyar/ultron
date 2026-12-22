import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { getT } from '@/lib/look';
import { currentUser } from '@/lib/session';
import { login } from '../actions';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  if (await currentUser()) redirect('/files');
  const t = await getT();
  return (
    <>
      <h1>{t('Sign in')}</h1>
      {(await searchParams).new && <p className="message ok">{t('Your new password works, you can sign in with it now.')}</p>}
      <ActionForm action={login} submit={t('Sign in')}>
        <label className="field"><span>{t('Username')}</span><input type="text" name="username" autoComplete="username" autoCapitalize="none" required autoFocus /></label>
        <label className="field"><span>{t('Password')}</span><input type="password" name="password" autoComplete="current-password" required /></label>
      </ActionForm>
      <nav className="auth-links">
        <Link href="/register">{t('Sign up with an invite code')}</Link>
        <Link href="/forgot">{t('Forgotten password')}</Link>
      </nav>
    </>
  );
}
