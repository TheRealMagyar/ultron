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
        <span>{t('Név')}</span>
        <input type="text" name="name" defaultValue={rank?.name} required maxLength={40} />
      </label>
      <label className="checkbox"><input type="checkbox" name="download" defaultChecked={rank?.download} />{t('Letölthet')}</label>
      <label className="checkbox"><input type="checkbox" name="upload" defaultChecked={rank?.upload} />{t('Feltölthet')}</label>
      <label className="checkbox"><input type="checkbox" name="delete" defaultChecked={rank?.delete} />{t('Törölhet')}</label>
      <label className="checkbox"><input type="checkbox" name="torrents" defaultChecked={rank?.torrents} />{t('Láthat torrenteket')}</label>
    </>
  );
}

export default async function Page() {
  await requireAdmin();
  const t = await getT();
  const ranks = await listRanks();

  return (
    <section className="page">
      <header className="page-head"><h1>{t('Rangok')}</h1></header>
      <p className="hint">
        {t('A rang mondja meg, hogy valaki legfeljebb mit tehet. Azt, hogy hol teheti, a megosztás dönti el: mindkettőnek engednie kell.')}
      </p>
      <div className="grid-2">
        {ranks.map((rank) => (
          <article key={rank.id} className="card">
            <h2>{rank.name}</h2>
            <p className="hint">{t('{count} felhasználó', { count: rank.users })}</p>
            {rank.admin ? <p>{t('Mindent lát és mindent megtehet. Ez a rang nem módosítható.')}</p> : (
              <>
                <ActionForm
                  key={[rank.name, rank.download, rank.upload, rank.delete, rank.torrents].join()}
                  action={saveRank}
                  submit={t('Mentés')}
                  tone="plain"
                >
                  <Fields rank={rank} t={t} />
                </ActionForm>
                {rank.users + rank.invites > 0 ? (
                  <p className="hint">{t('Akkor törölhető, ha egy felhasználónak és egy meghívónak sem ez a rangja.')}</p>
                ) : (
                  <ActionForm action={deleteRank} submit={t('Rang törlése')} tone="danger">
                    <input type="hidden" name="id" value={rank.id} />
                    <p className="hint">{t('A rangnak szóló megosztások is törlődnek.')}</p>
                  </ActionForm>
                )}
              </>
            )}
          </article>
        ))}
        <article className="card">
          <h2>{t('Új rang')}</h2>
          <ActionForm action={saveRank} submit={t('Létrehozás')}><Fields t={t} /></ActionForm>
        </article>
      </div>
    </section>
  );
}
