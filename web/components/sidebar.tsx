'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from './icon';
import { useT } from './language';

type Tab = { href: string; icon: IconName; label: string };

const TABS: Tab[] = [
  { href: '/files', icon: 'folder', label: 'Files' },
  { href: '/torrents', icon: 'torrent', label: 'Torrents' },
  { href: '/converter', icon: 'convert', label: 'Converter' },
  { href: '/account', icon: 'user', label: 'My account' },
];

const ADMIN_TABS: Tab[] = [
  { href: '/admin/shares', icon: 'share', label: 'Shares' },
  { href: '/admin/users', icon: 'user', label: 'Users' },
  { href: '/admin/ranks', icon: 'rank', label: 'Ranks' },
  { href: '/admin/invites', icon: 'key', label: 'Invites' },
  { href: '/admin/activity', icon: 'list', label: 'Activity' },
  { href: '/admin/settings', icon: 'settings', label: 'Settings' },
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
      <nav className="main-nav" aria-label={t('Main menu')}>
        {TABS.map(link)}
        {admin && <><h2>{t('Manage')}</h2>{ADMIN_TABS.map(link)}</>}
      </nav>
    </aside>
  );
}
