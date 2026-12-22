import { ActionForm } from '@/components/action-form';
import { Icon } from '@/components/icon';
import { getLook, getT } from '@/lib/look';
import { requireUser } from '@/lib/session';
import { hasTwoFactor, recoveryCodesLeft } from '@/lib/two-factor';
import { changeEmail, changePassword, saveLook, signOut } from './actions';
import { TwoFactor } from './two-factor';

export default async function AccountPage() {
  const user = await requireUser();
  const t = await getT();
  const { language, theme, planet } = await getLook();
  return (
    <div className="page">
      <header className="page-head">
        <h1>{user.username}</h1>
        <span className="badge">{user.rank.name}</span>
        <form action={signOut}><button className="btn"><Icon name="logout" />{t('Sign out')}</button></form>
      </header>
      <div className="grid-2">
        <section className="card">
          <h2>{t('Password')}</h2>
          <ActionForm action={changePassword} submit={t('Change password')}>
            <input type="text" name="username" autoComplete="username" value={user.username} readOnly hidden />
            <label className="field"><span>{t('Current password')}</span><input type="password" name="current" autoComplete="current-password" required /></label>
            <label className="field"><span>{t('New password')}</span><input type="password" name="password" autoComplete="new-password" minLength={10} required /></label>
            <label className="field"><span>{t('New password again')}</span><input type="password" name="again" autoComplete="new-password" required /></label>
          </ActionForm>
        </section>
        <section className="card">
          <h2>{t('Two-factor sign-in')}</h2>
          <TwoFactor enabled={await hasTwoFactor(user.id)} codesLeft={await recoveryCodesLeft(user.id)} />
        </section>
        <section className="card">
          <h2>{t('Email')}</h2>
          <p className="hint">{t('The link for a forgotten password goes to this address. Optional.')}</p>
          <ActionForm action={changeEmail} submit={t('Save')}>
            <label className="field"><span>{t('Email')}</span><input key={user.email} type="email" name="email" autoComplete="email" defaultValue={user.email ?? ''} /></label>
            <label className="field"><span>{t('Current password')}</span><input type="password" name="current" autoComplete="current-password" required /></label>
          </ActionForm>
        </section>
        <section className="card">
          <h2>{t('Appearance')}</h2>
          <ActionForm key={`${language}${theme}${planet}`} action={saveLook} submit={t('Save')}>
            <label className="field"><span>{t('Language')}</span>
              <select name="lang" defaultValue={language}><option value="hu">Magyar</option><option value="en">English</option></select>
            </label>
            <label className="field"><span>{t('Mode')}</span>
              <select name="theme" defaultValue={theme}><option value="dark">{t('Dark')}</option><option value="extra">{t('Extra dark')}</option></select>
            </label>
            <label className="field"><span>{t('Planet')}</span>
              <select name="planet" defaultValue={planet}><option value="earth">{t('Earth')}</option><option value="mars">{t('Mars')}</option></select>
            </label>
          </ActionForm>
        </section>
      </div>
    </div>
  );
}
