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
      <h1>{t('Sign up')}</h1>
      <ActionForm action={signUp} submit={t('Sign up')}>
        <label className="field"><span>{t('Invite code')}</span><input type="text" name="code" autoComplete="off" defaultValue={typeof code === 'string' ? code : ''} required /></label>
        <label className="field"><span>{t('Username')}</span><input type="text" name="username" autoComplete="username" autoCapitalize="none" minLength={3} maxLength={32} required /></label>
        <label className="field"><span>{t('Password')}</span><input type="password" name="password" autoComplete="new-password" minLength={10} required /></label>
        <label className="field"><span>{t('Password again')}</span><input type="password" name="again" autoComplete="new-password" required /></label>
        <label className="field"><span>{t('Email (optional, used for forgotten passwords)')}</span><input type="email" name="email" autoComplete="email" /></label>
        <p className="hint">{t('The admin of this server can see when you sign in, from which IP address, and which files you open or upload. These entries are deleted after 90 days.')}</p>
      </ActionForm>
      <nav className="auth-links"><Link href="/login">{t('I already have an account')}</Link></nav>
    </>
  );
}
