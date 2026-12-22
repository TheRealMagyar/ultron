'use client';
import { useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { CopyButton } from '@/components/copy-button';
import { useT } from '@/components/language';
import { createInvite } from '../actions';

type Option = { id: number; name: string; admin: boolean };

export function InviteForm({ ranks }: { ranks: Option[] }) {
  const t = useT();
  const [rank, setRank] = useState(ranks.find((item) => !item.admin)?.id ?? ranks[0]?.id);

  return (
    <ActionForm
      action={createInvite}
      submit={t('Create code')}
      result={({ code, link }) => (
        <div className="once">
          <p>{t('Invite code')}: <code>{code}</code> <CopyButton text={code} /></p>
          <p>{t('Link')}: <code>{link}</code> <CopyButton text={link} /></p>
          <p className="hint">{t('Shown only now, so copy it.')}</p>
        </div>
      )}
    >
      <label className="field">
        <span>{t('Rank given at registration')}</span>
        <select name="rank" value={rank} onChange={(event) => setRank(Number(event.target.value))}>
          {ranks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {ranks.find((item) => item.id === rank)?.admin && (
        <p className="message error" role="alert">
          {t('Whoever registers with this sees everything, can delete everything, and can even lock you out.')}
        </p>
      )}
      <label className="field">
        <span>{t('Note, for example who it is for')}</span>
        <input type="text" name="note" maxLength={100} />
      </label>
      <label className="field">
        <span>{t('How many people can use it')}</span>
        <input type="number" name="uses" min={1} max={100} defaultValue={1} required />
      </label>
      <label className="field">
        <span>{t('Valid for how many days')}</span>
        <input type="number" name="days" min={1} max={90} defaultValue={7} required />
      </label>
    </ActionForm>
  );
}
