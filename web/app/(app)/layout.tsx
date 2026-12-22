import type { ReactNode } from 'react';
import { Sidebar } from '@/components/sidebar';
import { requireUser } from '@/lib/session';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <div className="app">
      <Sidebar admin={user.rank.admin} />
      <main className="main">{children}</main>
    </div>
  );
}
