'use client';
import { useActionState } from 'react';
import { useRouter } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { CopyButton } from '@/components/copy-button';
import { useT } from '@/components/language';
import type { Result } from '@/lib/result';
import type { Setup } from '@/lib/two-factor';
import { beginTwoFactor, confirmTwoFactor, endTwoFactor } from './two-factor-actions';

export function TwoFactor({ enabled, codesLeft }: { enabled: boolean; codesLeft: number }) {
  return enabled ? <TurnOff codesLeft={codesLeft} /> : <TurnOn />;
}

function PasswordField() {
  const t = useT();
  return <label className="field"><span>{t('Current password')}</span><input type="password" name="current" autoComplete="current-password" required /></label>;
}

function CodeField({ label }: { label: string }) {
  return <label className="field"><span>{label}</span><input type="text" name="code" autoComplete="one-time-code" maxLength={40} required /></label>;
}

function TurnOn() {
  const t = useT();
  const router = useRouter();
  const [setup, begin, starting] = useActionState<Result<Setup>, FormData>(beginTwoFactor, {});
  const [confirmed, confirm, confirming] = useActionState<Result<string[]>, FormData>(confirmTwoFactor, {});

  if (confirmed.data) {
    return (
      <div className="form">
        <p className="message ok" role="status">{t('Two-factor sign-in is on.')}</p>
        <p>{t('Save these recovery codes somewhere safe, not only on your phone. Each works once instead of a code, for example if you lose your phone. They are shown only now.')}</p>
        <pre className="codes">{confirmed.data.join('\n')}</pre>
        <CopyButton text={confirmed.data.join('\n')} />
        <button type="button" className="btn primary" onClick={() => router.refresh()}>{t('I have saved them')}</button>
      </div>
    );
  }
  if (setup.data) {
    return (
      <form action={confirm} className="form">
        <p>{t('Scan this with Google Authenticator or a similar app, then enter the 6-digit code it shows.')}</p>
        <img className="qr" src={setup.data.qr} alt={t('QR code')} width={200} height={200} />
        <p className="hint">{t('If you cannot scan it, enter this key in the app:')} <code>{setup.data.key}</code></p>
        <CodeField label={t('Code')} />
        <button className="btn primary" disabled={confirming}>{t('Turn on')}</button>
        {confirmed.error && <p className="message error" role="alert">{confirmed.error}</p>}
      </form>
    );
  }
  return (
    <form action={begin} className="form">
      <p className="hint">{t('After your password, the site also asks for a code from an app on your phone, such as Google Authenticator. A stolen password alone is then not enough to sign in.')}</p>
      <PasswordField />
      <button className="btn primary" disabled={starting}>{t('Set up')}</button>
      {setup.error && <p className="message error" role="alert">{setup.error}</p>}
    </form>
  );
}

function TurnOff({ codesLeft }: { codesLeft: number }) {
  const t = useT();
  return (
    <ActionForm action={endTwoFactor} submit={t('Turn off')} tone="danger">
      <p className="message ok">{t('Two-factor sign-in is on.')}</p>
      <p className="hint">{t('Unused recovery codes: {count}. To get new ones, turn it off and set it up again.', { count: codesLeft })}</p>
      <PasswordField />
      <CodeField label={t('Code or recovery code')} />
    </ActionForm>
  );
}
