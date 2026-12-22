import { ActionForm } from '@/components/action-form';
import { Icon } from '@/components/icon';
import { getLook, getT } from '@/lib/look';
import { requireUser } from '@/lib/session';
import { changeEmail, changePassword, saveLook, signOut } from './actions';

export default async function AccountPage() {
  const user = await requireUser();
  const t = await getT();
  const { language, theme, planet } = await getLook();
  return (
    <div className="page">
      <header className="page-head">
        <h1>{user.username}</h1>
        <span className="badge">{user.rank.name}</span>
        <form action={signOut}><button className="btn"><Icon name="logout" />{t('Kijelentkezés')}</button></form>
      </header>
      <div className="grid-2">
        <section className="card">
          <h2>{t('Jelszó')}</h2>
          <ActionForm action={changePassword} submit={t('Jelszó módosítása')}>
            <input type="text" name="username" autoComplete="username" value={user.username} readOnly hidden />
            <label className="field"><span>{t('Mostani jelszó')}</span><input type="password" name="current" autoComplete="current-password" required /></label>
            <label className="field"><span>{t('Új jelszó')}</span><input type="password" name="password" autoComplete="new-password" minLength={10} required /></label>
            <label className="field"><span>{t('Új jelszó még egyszer')}</span><input type="password" name="again" autoComplete="new-password" required /></label>
          </ActionForm>
        </section>
        <section className="card">
          <h2>{t('E-mail-cím')}</h2>
          <p className="hint">{t('Elfelejtett jelszónál erre a címre megy a link. Nem kötelező.')}</p>
          <ActionForm action={changeEmail} submit={t('Mentés')}>
            <label className="field"><span>{t('E-mail-cím')}</span><input key={user.email} type="email" name="email" autoComplete="email" defaultValue={user.email ?? ''} /></label>
            <label className="field"><span>{t('Mostani jelszó')}</span><input type="password" name="current" autoComplete="current-password" required /></label>
          </ActionForm>
        </section>
        <section className="card">
          <h2>{t('Megjelenés')}</h2>
          <ActionForm key={`${language}${theme}${planet}`} action={saveLook} submit={t('Mentés')}>
            <label className="field"><span>{t('Nyelv')}</span>
              <select name="lang" defaultValue={language}><option value="hu">Magyar</option><option value="en">English</option></select>
            </label>
            <label className="field"><span>{t('Mód')}</span>
              <select name="theme" defaultValue={theme}><option value="dark">{t('Sötét')}</option><option value="extra">{t('Extra sötét')}</option></select>
            </label>
            <label className="field"><span>{t('Bolygó')}</span>
              <select name="planet" defaultValue={planet}><option value="earth">{t('Föld')}</option><option value="mars">{t('Mars')}</option></select>
            </label>
          </ActionForm>
        </section>
      </div>
    </div>
  );
}
