import { ActionForm } from '@/components/action-form';
import { listRanks, listUsers } from '@/lib/admin';
import { formatDate, translator } from '@/lib/i18n';
import { getLook } from '@/lib/look';
import { requireAdmin } from '@/lib/session';
import { deleteUser, setUserDisabled, setUserEmail, setUserRank } from '../actions';
import { ResetLink } from './reset-link';

export default async function Page() {
  const admin = await requireAdmin();
  const { language } = await getLook();
  const t = translator(language);
  const [users, ranks] = await Promise.all([listUsers(), listRanks()]);

  return (
    <section className="page">
      <header className="page-head"><h1>{t('Felhasználók')}</h1></header>
      <p className="hint">{t('Új felhasználó meghívókóddal regisztrálhat, a Meghívók oldalon készíthetsz neki.')}</p>
      <div className="rows">
        {users.map((user) => (
          <details key={user.id} className="card">
            <summary className="row">
              <span className="row-main">
                <strong>{user.username}</strong>
                <span className="hint">
                  {user.lastLogin
                    ? t('Utolsó belépés: {date}', { date: formatDate(user.lastLogin, language) })
                    : t('Még nem lépett be')}
                </span>
              </span>
              {user.id === admin.id && <span className="badge">{t('Te')}</span>}
              {user.disabled && <span className="badge">{t('Letiltva')}</span>}
              <span className="badge">{ranks.find((rank) => rank.id === user.rankId)?.name}</span>
            </summary>
            <div className="grid-2">
              {/* A key miatt a mentett érték lesz az új alapérték, a React ugyanis mentés után visszaállítja a mezőket. */}
              <ActionForm key={`rank-${user.rankId}`} action={setUserRank} submit={t('Rang mentése')} tone="plain">
                <input type="hidden" name="id" value={user.id} />
                <label className="field">
                  <span>{t('Rang')}</span>
                  <select name="rank" defaultValue={user.rankId}>
                    {ranks.map((rank) => <option key={rank.id} value={rank.id}>{rank.name}</option>)}
                  </select>
                </label>
              </ActionForm>
              <ActionForm key={`email-${user.email}`} action={setUserEmail} submit={t('E-mail mentése')} tone="plain">
                <input type="hidden" name="id" value={user.id} />
                <label className="field">
                  <span>{t('E-mail-cím (nem kötelező)')}</span>
                  <input type="email" name="email" defaultValue={user.email ?? ''} maxLength={254} />
                </label>
              </ActionForm>
              <ResetLink id={user.id} />
              <ActionForm
                key={`disabled-${user.disabled}`}
                action={setUserDisabled}
                submit={user.disabled ? t('Engedélyezés') : t('Letiltás')}
                tone="plain"
              >
                <input type="hidden" name="id" value={user.id} />
                <input type="hidden" name="disabled" value={String(!user.disabled)} />
                <p className="hint">{t('Letiltva nem tud belépni, és a mostani bejelentkezései is megszűnnek.')}</p>
              </ActionForm>
              <details>
                <summary>{t('Felhasználó törlése')}</summary>
                <ActionForm action={deleteUser} submit={t('Végleges törlés')} tone="danger">
                  <input type="hidden" name="id" value={user.id} />
                  <p className="hint">{t('A fiókja és a neki szóló megosztások törlődnek. A feltöltött fájljai megmaradnak.')}</p>
                </ActionForm>
              </details>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
