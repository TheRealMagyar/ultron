'use client';
import { DAY, HOUR, isLifetime, type Lifetime } from '@/lib/expiry';
import { useT } from './language';

const PRESETS = [
  { value: HOUR, label: '1 hour' },
  { value: DAY, label: '1 day' },
  { value: 7 * DAY, label: '7 days' },
  { value: 30 * DAY, label: '30 days' },
];

/** What is chosen in the field. The amount and the unit count only for the custom choice. */
export type LifetimeChoice = { choice: string; amount: string; unit: number };

export const DEFAULT_CHOICE: LifetimeChoice = { choice: String(7 * DAY), amount: '12', unit: HOUR };

/** The chosen time, or undefined if the amount typed in is not usable. */
export function lifetimeOf({ choice, amount, unit }: LifetimeChoice): Lifetime | undefined {
  if (choice === 'never') return null;
  const minutes = choice === 'custom' ? Number(amount) * unit : Number(choice);
  return isLifetime(minutes) ? minutes : undefined;
}

/** Chooses how long a public link works, counted from the moment it is saved. */
export function LifetimeField({ value, onChange }: { value: LifetimeChoice; onChange: (value: LifetimeChoice) => void }) {
  const t = useT();
  const change = (next: Partial<LifetimeChoice>) => onChange({ ...value, ...next });

  return (
    <>
      <label className="field">
        <span>{t('Link expires after')}</span>
        <select value={value.choice} onChange={(event) => change({ choice: event.target.value })}>
          {PRESETS.map((preset) => <option key={preset.value} value={preset.value}>{t(preset.label)}</option>)}
          <option value="custom">{t('Other…')}</option>
          <option value="never">{t('Never')}</option>
        </select>
      </label>
      {value.choice === 'custom' && (
        <>
          <input type="number" min={1} value={value.amount} aria-label={t('Amount')} onChange={(event) => change({ amount: event.target.value })} />
          <select value={value.unit} aria-label={t('Unit')} onChange={(event) => change({ unit: Number(event.target.value) })}>
            <option value={1}>{t('minutes')}</option>
            <option value={HOUR}>{t('hours')}</option>
            <option value={DAY}>{t('days')}</option>
          </select>
        </>
      )}
    </>
  );
}
