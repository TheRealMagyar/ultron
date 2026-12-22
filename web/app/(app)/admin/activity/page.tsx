import Link from 'next/link';
import { listActivity } from '@/lib/activity';
import { KEEP_DAYS } from '@/lib/activity-cleanup';
import { ACTIONS, DESKTOP_APP, GROUPS, isGroup, WARNINGS } from '@/lib/activity-names';
import { formatDate, translator } from '@/lib/i18n';
import { getLook } from '@/lib/look';
import { requireAdmin } from '@/lib/session';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Page({ searchParams }: Props) {
  await requireAdmin();
  const { language } = await getLook();
  const t = translator(language);
  const params = await searchParams;
  const group = isGroup(params.group) ? params.group : null;
  const search = typeof params.search === 'string' ? params.search.replaceAll('\0', '').trim().slice(0, 100) : '';
  const before = typeof params.before === 'string' && /^\d{1,18}$/.test(params.before) ? params.before : null;
  const { rows, older } = await listActivity({ group, search, before });
  const olderLink = new URLSearchParams({ ...(group && { group }), ...(search && { search }), before: older ?? '' });

  return (
    <section className="page">
      <header className="page-head"><h1>{t('Activity')}</h1></header>
      <p className="hint">{t('What people do on this website. Only admins see it. Entries are deleted after {days} days.', { days: KEEP_DAYS })}</p>
      <form className="filters">
        <label className="field">
          <span>{t('Show')}</span>
          <select name="group" defaultValue={group ?? ''} key={group}>
            <option value="">{t('Everything')}</option>
            {Object.entries(GROUPS).map(([name, { label }]) => <option key={name} value={name}>{t(label)}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{t('User, IP address or file')}</span>
          <input type="search" name="search" defaultValue={search} maxLength={100} />
        </label>
        <button className="btn">{t('Filter')}</button>
      </form>
      {rows.length === 0 ? <p className="empty">{t('No entries.')}</p> : (
        <div className="table-wrap">
          <table className="activity">
            <thead>
              <tr><th>{t('When')}</th><th>{t('User')}</th><th>{t('What happened')}</th><th>{t('IP address')}</th><th>{t('Device')}</th></tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="nowrap">{formatDate(row.at, language)}</td>
                  <td>{row.username === DESKTOP_APP ? t(DESKTOP_APP) : row.username ?? t('Not signed in')}</td>
                  <td>
                    <span className={WARNINGS.includes(row.action) ? 'bad' : undefined}>
                      {t((ACTIONS as Record<string, string>)[row.action] ?? row.action)}
                    </span>
                    {(row.target || row.detail) && (
                      <div className="hint">
                        {[row.target, row.action === 'share.changed' ? t('Shared with: {count}', { count: row.detail ?? 0 }) : row.detail]
                          .filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </td>
                  <td className="nowrap">{row.address ?? '–'}</td>
                  <td>{row.device ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(before || older) && (
        <div className="toolbar">
          {before && <Link className="btn" href={`/admin/activity?${new URLSearchParams({ ...(group && { group }), ...(search && { search }) })}`}>{t('Newest')}</Link>}
          {older && <Link className="btn" href={`/admin/activity?${olderLink}`}>{t('Older')}</Link>}
        </div>
      )}
    </section>
  );
}
