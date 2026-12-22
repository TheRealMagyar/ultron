'use client';
import { useActionState, type ReactNode } from 'react';
import type { FormAction, Result } from '@/lib/result';

type Props<Data> = {
  action: FormAction<Data>;
  submit: ReactNode;
  tone?: 'primary' | 'danger' | 'plain';
  className?: string;
  children?: ReactNode;
  /** Sikeres mentés után ez jelenik meg, például az egyszer látható kód. */
  result?: (data: Data) => ReactNode;
};

const TONES = { primary: 'btn primary', danger: 'btn danger', plain: 'btn' };

export function ActionForm<Data>({ action, submit, tone = 'primary', className = 'form', children, result }: Props<Data>) {
  const [state, run, pending] = useActionState<Result<Data>, FormData>(action, {});
  return (
    <form action={run} className={className}>
      {children}
      <button className={TONES[tone]} disabled={pending}>{submit}</button>
      {state.error && <p className="message error" role="alert">{state.error}</p>}
      {state.ok && <p className="message ok" role="status">{state.ok}</p>}
      {state.data !== undefined && result?.(state.data)}
    </form>
  );
}
