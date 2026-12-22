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
      <header className="page-head"><h1>{t('Settings')}</h1></header>
      <div className="grid-2">
        <article className="card">
          <h2>{t('Site address')}</h2>
          <ActionForm key={url} action={saveSiteUrl} submit={t('Save')}>
            <label className="field">
              <span>{t('Address')}</span>
              <input type="url" name="url" defaultValue={url} required maxLength={200} />
            </label>
            <p className="hint">{t('Used in invites and password links. Change it here once you have a domain.')}</p>
          </ActionForm>
        </article>
        <article className="card">
          <h2>{t('Sending email')}</h2>
          <p className="hint">{t('Needed for forgotten passwords. Without it, you can create password links on the Users page.')}</p>
          <ActionForm key={[mail?.host, mail?.port, mail?.user, mail?.from].join()} action={saveMailSettings} submit={t('Save')}>
            <label className="field">
              <span>{t('SMTP server')}</span>
              <input type="text" name="host" defaultValue={mail?.host} placeholder="smtp.gmail.com" required />
            </label>
            <label className="field">
              <span>{t('Port')}</span>
              <input type="number" name="port" defaultValue={mail?.port ?? 587} min={1} max={65535} required />
            </label>
            <label className="field">
              <span>{t('Username')}</span>
              <input type="text" name="user" defaultValue={mail?.user} autoComplete="off" maxLength={200} />
            </label>
            <label className="field">
              <span>{t('Password')}</span>
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                maxLength={500}
                placeholder={mail?.sealedPassword ? t('Saved, leave empty to keep it') : ''}
              />
            </label>
            <label className="field">
              <span>{t('Sender email address')}</span>
              <input type="email" name="from" defaultValue={mail?.from} required maxLength={254} />
            </label>
            <p className="hint">{t('Gmail needs an app password, not your normal account password.')}</p>
          </ActionForm>
          {mail && (
            <>
              <ActionForm action={sendTestMail} submit={t('Send test email')} tone="plain">
                <p className="hint">
                  {admin.email
                    ? t('Goes to: {email}', { email: admin.email })
                    : t('First set your own email address on the My account page.')}
                </p>
              </ActionForm>
              <ActionForm action={removeMailSettings} submit={t('Turn off sending email')} tone="danger" />
            </>
          )}
        </article>
      </div>
    </section>
  );
}
