import { ActionForm } from '@/components/action-form';
import { getT } from '@/lib/look';
import { requireAdmin } from '@/lib/session';
import { mailSettings, siteUrl } from '@/lib/settings';
import { removeMailSettings, saveMailSettings, saveSiteUrl, sendTestMail } from '../actions';

export default async function Page() {
  const admin = await requireAdmin();
  const t = await getT();
  const [url, mail] = await Promise.all([siteUrl(), mailSettings()]);

  return (
    <section className="page">
      <header className="page-head"><h1>{t('Beállítások')}</h1></header>
      <div className="grid-2">
        <article className="card">
          <h2>{t('Az oldal címe')}</h2>
          <ActionForm key={url} action={saveSiteUrl} submit={t('Mentés')}>
            <label className="field">
              <span>{t('Cím')}</span>
              <input type="url" name="url" defaultValue={url} required maxLength={200} />
            </label>
            <p className="hint">{t('Ez kerül a meghívókba és a jelszólinkekbe. Ha lesz domained, itt írd át.')}</p>
          </ActionForm>
        </article>
        <article className="card">
          <h2>{t('E-mail-küldés')}</h2>
          <p className="hint">{t('Az elfelejtett jelszóhoz kell. Nélküle a Felhasználók oldalon te adhatsz jelszólinket.')}</p>
          <ActionForm key={[mail?.host, mail?.port, mail?.user, mail?.from].join()} action={saveMailSettings} submit={t('Mentés')}>
            <label className="field">
              <span>{t('SMTP-kiszolgáló')}</span>
              <input type="text" name="host" defaultValue={mail?.host} placeholder="smtp.gmail.com" required />
            </label>
            <label className="field">
              <span>{t('Port')}</span>
              <input type="number" name="port" defaultValue={mail?.port ?? 587} min={1} max={65535} required />
            </label>
            <label className="field">
              <span>{t('Felhasználónév')}</span>
              <input type="text" name="user" defaultValue={mail?.user} autoComplete="off" maxLength={200} />
            </label>
            <label className="field">
              <span>{t('Jelszó')}</span>
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                maxLength={500}
                placeholder={mail?.sealedPassword ? t('Mentve, üresen hagyva nem változik') : ''}
              />
            </label>
            <label className="field">
              <span>{t('Feladó e-mail-címe')}</span>
              <input type="email" name="from" defaultValue={mail?.from} required maxLength={254} />
            </label>
            <p className="hint">{t('Gmailnél alkalmazásjelszó kell, nem a fiókod rendes jelszava.')}</p>
          </ActionForm>
          {mail && (
            <>
              <ActionForm action={sendTestMail} submit={t('Próbalevél küldése')} tone="plain">
                <p className="hint">
                  {admin.email
                    ? t('Ide megy: {email}', { email: admin.email })
                    : t('Előbb add meg a saját e-mail-címedet a Fiókom oldalon.')}
                </p>
              </ActionForm>
              <ActionForm action={removeMailSettings} submit={t('E-mail-küldés kikapcsolása')} tone="danger" />
            </>
          )}
        </article>
      </div>
    </section>
  );
}
