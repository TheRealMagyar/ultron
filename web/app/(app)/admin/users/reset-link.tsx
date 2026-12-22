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
      submit={t('Create password link')}
      tone="plain"
      result={(link) => (
        <div className="once">
          <code>{link}</code>
          <CopyButton text={link} />
          <p className="hint">{t('Shown only now, and works once. Send it only to them.')}</p>
        </div>
      )}
    >
      <input type="hidden" name="id" value={id} />
      <p className="hint">{t('This link lets them set a new password if they forgot the old one.')}</p>
    </ActionForm>
  );
}
