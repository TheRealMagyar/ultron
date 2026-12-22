import { ActionForm } from '@/components/action-form';
import { listInvites, listRanks, type InviteRow } from '@/lib/admin';
import { formatDate, translator } from '@/lib/i18n';
import { getLook } from '@/lib/look';
import { requireAdmin } from '@/lib/session';
import { revokeInvite } from '../actions';
import { InviteForm } from './invite-form';

function stateOf(invite: InviteRow) {
  if (invite.uses >= invite.maxUses) return 'Felhasználva';
  return invite.expired ? 'Lejárt' : 'Él';
}

export default async function Page() {
  await requireAdmin();
  const { language } = await getLook();
  const t = translator(language);
  const [invites, ranks] = await Promise.all([listInvites(), listRanks()]);

  return (
    <section className="page">
      <header className="page-head"><h1>{t('Meghívók')}</h1></header>
      <article className="card">
        <h2>{t('Új meghívó')}</h2>
        <InviteForm ranks={ranks.map(({ id, name, admin }) => ({ id, name, admin }))} />
      </article>
      {invites.length === 0 ? <p className="empty">{t('Még nincs meghívó.')}</p> : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t('Megjegyzés')}</th><th>{t('Rang')}</th><th>{t('Felhasználás')}</th>
                <th>{t('Lejárat')}</th><th>{t('Állapot')}</th><th />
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
                        submit={state === 'Él' ? t('Visszavonás') : t('Törlés a listából')}
                        tone={state === 'Él' ? 'danger' : 'plain'}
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
