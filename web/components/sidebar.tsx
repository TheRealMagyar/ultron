'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from './icon';
import { useT } from './language';

type Tab = { href: string; icon: IconName; label: string };

const TABS: Tab[] = [
  { href: '/files', icon: 'folder', label: 'Fájlok' },
  { href: '/torrents', icon: 'torrent', label: 'Torrentek' },
  { href: '/account', icon: 'user', label: 'Fiókom' },
];

const ADMIN_TABS: Tab[] = [
  { href: '/admin/shares', icon: 'share', label: 'Megosztások' },
  { href: '/admin/users', icon: 'user', label: 'Felhasználók' },
  { href: '/admin/ranks', icon: 'rank', label: 'Rangok' },
  { href: '/admin/invites', icon: 'key', label: 'Meghívók' },
  { href: '/admin/settings', icon: 'settings', label: 'Beállítások' },
];

export function Sidebar({ admin }: { admin: boolean }) {
  const t = useT();
  const pathname = usePathname();
  const link = ({ href, icon, label }: Tab) => {
    const active = pathname === href || pathname.startsWith(`${href}/`);
    return (
      <Link key={href} href={href} className={active ? 'tab active' : 'tab'} aria-current={active ? 'page' : undefined}>
        <Icon name={icon} />{t(label)}
      </Link>
    );
  };
  return (
    <aside className="sidebar">
      <div className="brand"><img src="/logo.svg" alt="" width={34} height={34} /><strong>Home Server</strong></div>
      <nav className="main-nav" aria-label={t('Fő menü')}>
        {TABS.map(link)}
        {admin && <><h2>{t('Kezelés')}</h2>{ADMIN_TABS.map(link)}</>}
      </nav>
    </aside>
  );
}
