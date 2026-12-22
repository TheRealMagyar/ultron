'use client';
import { createContext, use, type ReactNode } from 'react';
import { translator, type Language } from '@/lib/i18n';

const Context = createContext<Language>('en');

export function LanguageProvider({ language, children }: { language: Language; children: ReactNode }) {
  return <Context value={language}>{children}</Context>;
}

export const useLanguage = () => use(Context);
export const useT = () => translator(use(Context));
