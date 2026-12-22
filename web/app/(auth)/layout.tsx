import type { ReactNode } from 'react';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="auth">
      <section className="card">
        <div className="brand"><img src="/logo.svg" alt="" width={38} height={38} /><strong>Home Server</strong></div>
        {children}
      </section>
    </main>
  );
}
