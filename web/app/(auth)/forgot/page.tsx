import Link from 'next/link';
import { ActionForm } from '@/components/action-form';
import { getT } from '@/lib/look';
import { forgot } from '../actions';

export default async function ForgotPage() {
  const t = await getT();
  return (
    <>
      <h1>{t('Forgotten password')}</h1>
      <p className="hint">{t('We will send a link where you can choose a new password.')}</p>
      <ActionForm action={forgot} submit={t('Request link')}>
        <label className="field"><span>{t('Username or email')}</span><input type="text" name="name" autoComplete="username" autoCapitalize="none" required /></label>
      </ActionForm>
      <nav className="auth-links"><Link href="/login">{t('Back to sign in')}</Link></nav>
    </>
  );
}
