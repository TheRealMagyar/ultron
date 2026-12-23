import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { getT } from '@/lib/look';
import { loginCookie, pendingLogin } from '@/lib/two-factor';
import { enterCode } from '../../actions';

export default async function CodePage() {
  if (!await pendingLogin(await loginCookie())) redirect('/login');
  const t = await getT();
  return (
    <>
      <h1>{t('Two-factor sign-in')}</h1>
      <p className="hint">{t('Enter the 6-digit code from your authenticator app. If you do not have your phone, enter a recovery code.')}</p>
      <ActionForm action={enterCode} submit={t('Sign in')}>
        <label className="field"><span>{t('Code')}</span><input type="text" name="code" autoComplete="one-time-code" autoCapitalize="characters" maxLength={40} required autoFocus /></label>
      </ActionForm>
      <nav className="auth-links"><Link href="/login">{t('Back to sign in')}</Link></nav>
    </>
  );
}
