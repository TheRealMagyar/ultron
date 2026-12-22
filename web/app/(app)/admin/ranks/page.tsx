import { ActionForm } from '@/components/action-form';
import { listRanks, type RankRow } from '@/lib/admin';
import type { Translate } from '@/lib/i18n';
import { getT } from '@/lib/look';
import { requireAdmin } from '@/lib/session';
import { deleteRank, saveRank } from '../actions';

function Fields({ rank, t }: { rank?: RankRow; t: Translate }) {
  return (
    <>
      {rank && <input type="hidden" name="id" value={rank.id} />}
      <label className="field">
        <span>{t('Name')}</span>
        <input type="text" name="name" defaultValue={rank?.name} required maxLength={40} />
      </label>
      <label className="checkbox"><input type="checkbox" name="download" defaultChecked={rank?.download} />{t('Can download')}</label>
      <label className="checkbox"><input type="checkbox" name="upload" defaultChecked={rank?.upload} />{t('Can upload')}</label>
      <label className="checkbox"><input type="checkbox" name="delete" defaultChecked={rank?.delete} />{t('Can delete')}</label>
      <label className="checkbox"><input type="checkbox" name="torrents" defaultChecked={rank?.torrents} />{t('Can see torrents')}</label>
    </>
  );
}

export default async function Page() {
  await requireAdmin();
  const t = await getT();
  const ranks = await listRanks();

  return (
    <section className="page">
      <header className="page-head"><h1>{t('Ranks')}</h1></header>
      <p className="hint">
        {t('The rank sets the most someone can do. Shares decide where they can do it: both have to allow it.')}
      </p>
      <div className="grid-2">
        {ranks.map((rank) => (
          <article key={rank.id} className="card">
            <h2>{rank.name}</h2>
            <p className="hint">{t('Users: {count}', { count: rank.users })}</p>
            {rank.admin ? <p>{t('Sees everything and can do everything. This rank cannot be changed.')}</p> : (
              <>
                <ActionForm
                  key={[rank.name, rank.download, rank.upload, rank.delete, rank.torrents].join()}
                  action={saveRank}
                  submit={t('Save')}
                  tone="plain"
                >
                  <Fields rank={rank} t={t} />
                </ActionForm>
                {rank.users + rank.invites > 0 ? (
                  <p className="hint">{t('It can be deleted once no user and no invite has this rank.')}</p>
                ) : (
                  <ActionForm action={deleteRank} submit={t('Delete rank')} tone="danger">
                    <input type="hidden" name="id" value={rank.id} />
                    <p className="hint">{t('Shares given to this rank are deleted too.')}</p>
                  </ActionForm>
                )}
              </>
            )}
          </article>
        ))}
        <article className="card">
          <h2>{t('New rank')}</h2>
          <ActionForm action={saveRank} submit={t('Create')}><Fields t={t} /></ActionForm>
        </article>
      </div>
    </section>
  );
}
