'use client';
import { ActionForm } from '@/components/action-form';
import { CopyButton } from '@/components/copy-button';
import { useT } from '@/components/language';
import { makeResetLink } from '../actions';

export function ResetLink({ id }: { id: number }) {
  const t = useT();
  return (
    <ActionForm
      action={makeResetLink}
      submit={t('Jelszólink készítése')}
      tone="plain"
      result={(link) => (
        <div className="once">
          <code>{link}</code>
          <CopyButton text={link} />
          <p className="hint">{t('Csak most látható, és egyszer használható. Csak neki küldd el.')}</p>
        </div>
      )}
    >
      <input type="hidden" name="id" value={id} />
      <p className="hint">{t('Ezen a linken új jelszót adhat meg, ha elfelejtette a régit.')}</p>
    </ActionForm>
  );
}
