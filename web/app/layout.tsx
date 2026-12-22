import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { LanguageProvider } from '@/components/language';
import { Sky } from '@/components/sky';
import { getLook } from '@/lib/look';
import './globals.css';

export const metadata: Metadata = {
  title: 'Home Server',
  icons: { icon: '/logo.svg' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#080d22', colorScheme: 'dark' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { language, theme, planet } = await getLook();
  return (
    <html lang={language} data-theme={theme}>
      <body>
        <Sky theme={theme} planet={planet} />
        <LanguageProvider language={language}>{children}</LanguageProvider>
      </body>
    </html>
  );
}
