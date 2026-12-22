import { ActionForm } from '@/components/action-form';
import { listInvites, listRanks, type InviteRow } from '@/lib/admin';
import { formatDate, translator } from '@/lib/i18n';
import { getLook } from '@/lib/look';
import { requireAdmin } from '@/lib/session';
import { revokeInvite } from '../actions';
import { InviteForm } from './invite-form';

function stateOf(invite: InviteRow) {
  if (invite.uses >= invite.maxUses) return 'Used up';
  return invite.expired ? 'Expired' : 'Active';
}

export default async function Page() {
  await requireAdmin();
  const { language } = await getLook();
  const t = translator(language);
  const [invites, ranks] = await Promise.all([listInvites(), listRanks()]);

  return (
    <section className="page">
      <header className="page-head"><h1>{t('Invites')}</h1></header>
      <article className="card">
        <h2>{t('New invite')}</h2>
        <InviteForm ranks={ranks.map(({ id, name, admin }) => ({ id, name, admin }))} />
      </article>
      {invites.length === 0 ? <p className="empty">{t('No invites yet.')}</p> : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t('Note')}</th><th>{t('Rank')}</th><th>{t('Used')}</th>
                <th>{t('Expires')}</th><th>{t('State')}</th><th />
              </tr>
            </thead>
            <tbody>
              {invites.map((invite) => {
                const state = stateOf(invite);
                return (
                  <tr key={invite.id}>
                    <td>{invite.note || '–'}</td>
                    <td>{invite.rank}</td>
                    <td>{invite.uses} / {invite.maxUses}</td>
                    <td>{formatDate(invite.expiresAt, language)}</td>
                    <td><span className="badge">{t(state)}</span></td>
                    <td>
                      <ActionForm
                        action={revokeInvite}
                        submit={state === 'Active' ? t('Revoke') : t('Remove from list')}
                        tone={state === 'Active' ? 'danger' : 'plain'}
                        className="row-actions"
                      >
                        <input type="hidden" name="id" value={invite.id} />
                      </ActionForm>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
