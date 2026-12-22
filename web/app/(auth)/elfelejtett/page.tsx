import Link from 'next/link';
import { ActionForm } from '@/components/action-form';
import { getT } from '@/lib/look';
import { forgot } from '../actions';

export default async function ForgotPage() {
  const t = await getT();
  return (
    <>
      <h1>{t('Elfelejtett jelszó')}</h1>
      <p className="hint">{t('Linket küldünk, amelyen új jelszót adhatsz meg.')}</p>
      <ActionForm action={forgot} submit={t('Link kérése')}>
        <label className="field"><span>{t('Felhasználónév vagy e-mail-cím')}</span><input type="text" name="name" autoComplete="username" autoCapitalize="none" required /></label>
      </ActionForm>
      <nav className="auth-links"><Link href="/belepes">{t('Vissza a belépéshez')}</Link></nav>
    </>
  );
}
