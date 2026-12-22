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
      submit={t('Kód készítése')}
      result={({ code, link }) => (
        <div className="once">
          <p>{t('Meghívókód')}: <code>{code}</code> <CopyButton text={code} /></p>
          <p>{t('Link')}: <code>{link}</code> <CopyButton text={link} /></p>
          <p className="hint">{t('Csak most látható, másold ki.')}</p>
        </div>
      )}
    >
      <label className="field">
        <span>{t('Rang, amit a regisztráló kap')}</span>
        <select name="rank" value={rank} onChange={(event) => setRank(Number(event.target.value))}>
          {ranks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {ranks.find((item) => item.id === rank)?.admin && (
        <p className="message error" role="alert">
          {t('Aki ezzel regisztrál, mindent lát, mindent törölhet, és téged is kizárhat.')}
        </p>
      )}
      <label className="field">
        <span>{t('Megjegyzés, például hogy kinek szól')}</span>
        <input type="text" name="note" maxLength={100} />
      </label>
      <label className="field">
        <span>{t('Hány ember regisztrálhat vele')}</span>
        <input type="number" name="uses" min={1} max={100} defaultValue={1} required />
      </label>
      <label className="field">
        <span>{t('Hány napig érvényes')}</span>
        <input type="number" name="days" min={1} max={90} defaultValue={7} required />
      </label>
    </ActionForm>
  );
}
