import { ActionForm } from '@/components/action-form';
import { listRanks, listUsers } from '@/lib/admin';
import { formatDate, translator } from '@/lib/i18n';
import { getLook } from '@/lib/look';
import { requireAdmin } from '@/lib/session';
import { deleteUser, endUserTwoFactor, setUserDisabled, setUserEmail, setUserRank } from '../actions';
import { ResetLink } from './reset-link';

export default async function Page() {
  const admin = await requireAdmin();
  const { language } = await getLook();
  const t = translator(language);
  const [users, ranks] = await Promise.all([listUsers(), listRanks()]);

  return (
    <section className="page">
      <header className="page-head"><h1>{t('Users')}</h1></header>
      <p className="hint">{t('New users register with an invite code, which you can create on the Invites page.')}</p>
      <div className="rows">
        {users.map((user) => (
          <details key={user.id} className="card">
            <summary className="row">
              <span className="row-main">
                <strong>{user.username}</strong>
                <span className="hint">
                  {user.lastLogin
                    ? t('Last sign-in: {date}', { date: formatDate(user.lastLogin, language) })
                    : t('Never signed in')}
                </span>
              </span>
              {user.id === admin.id && <span className="badge">{t('You')}</span>}
              {user.twoFactor && <span className="badge">{t('Two-factor')}</span>}
              {user.disabled && <span className="badge">{t('Disabled')}</span>}
              <span className="badge">{ranks.find((rank) => rank.id === user.rankId)?.name}</span>
            </summary>
            <div className="grid-2">
              {/* The key makes the saved value the new default, because React resets the fields after saving. */}
              <ActionForm key={`rank-${user.rankId}`} action={setUserRank} submit={t('Save rank')} tone="plain">
                <input type="hidden" name="id" value={user.id} />
                <label className="field">
                  <span>{t('Rank')}</span>
                  <select name="rank" defaultValue={user.rankId}>
                    {ranks.map((rank) => <option key={rank.id} value={rank.id}>{rank.name}</option>)}
                  </select>
                </label>
              </ActionForm>
              <ActionForm key={`email-${user.email}`} action={setUserEmail} submit={t('Save email')} tone="plain">
                <input type="hidden" name="id" value={user.id} />
                <label className="field">
                  <span>{t('Email address (optional)')}</span>
                  <input type="email" name="email" defaultValue={user.email ?? ''} maxLength={254} />
                </label>
              </ActionForm>
              <ResetLink id={user.id} />
              <ActionForm
                key={`disabled-${user.disabled}`}
                action={setUserDisabled}
                submit={user.disabled ? t('Enable') : t('Disable')}
                tone="plain"
              >
                <input type="hidden" name="id" value={user.id} />
                <input type="hidden" name="disabled" value={String(!user.disabled)} />
                <p className="hint">{t('A disabled user cannot sign in, and is signed out everywhere.')}</p>
              </ActionForm>
              {user.twoFactor && user.id !== admin.id && (
                <ActionForm action={endUserTwoFactor} submit={t('Turn off two-factor sign-in')} tone="plain">
                  <input type="hidden" name="id" value={user.id} />
                  <p className="hint">{t('For someone who lost their phone and recovery codes. Make sure that it is really them who asks.')}</p>
                </ActionForm>
              )}
              <details>
                <summary>{t('Delete user')}</summary>
                <ActionForm action={deleteUser} submit={t('Delete permanently')} tone="danger">
                  <input type="hidden" name="id" value={user.id} />
                  <p className="hint">{t('The account and its shares are deleted. Uploaded files are kept.')}</p>
                </ActionForm>
              </details>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
