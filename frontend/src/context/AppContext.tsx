import React, { createContext, useContext, useEffect, useState } from 'react';
import { translations, type Lang } from '../i18n/translations';
import { apiFetch } from '../lib/api';
import type { Lookups } from '../types';

interface AppContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: (typeof translations)['bn'] | (typeof translations)['en'];
  highContrast: boolean;
  toggleHighContrast: () => void;
  largeText: boolean;
  toggleLargeText: () => void;
  lookups: Lookups | null;
  lookupsError: string | null;
  districtLabel: (code: string) => string;
  barrierLabel: (code: string) => string;
  needLabel: (code: string) => string;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem('ss_lang');
    return saved === 'en' ? 'en' : 'bn';
  });
  const [highContrast, setHighContrast] = useState<boolean>(
    () => localStorage.getItem('ss_hc') === '1'
  );
  const [largeText, setLargeText] = useState<boolean>(
    () => localStorage.getItem('ss_lt') === '1'
  );
  const [lookups, setLookups] = useState<Lookups | null>(null);
  const [lookupsError, setLookupsError] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem('ss_lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('ss_hc', highContrast ? '1' : '0');
    document.documentElement.classList.toggle('high-contrast', highContrast);
  }, [highContrast]);

  useEffect(() => {
    localStorage.setItem('ss_lt', largeText ? '1' : '0');
    document.documentElement.classList.toggle('large-text', largeText);
  }, [largeText]);

  useEffect(() => {
    apiFetch<Lookups>('/public/lookups')
      .then((data) => {
        setLookups(data);
        setLookupsError(null);
      })
      .catch((err) => {
        setLookupsError(err instanceof Error ? err.message : 'Failed to load lookups');
      });
  }, []);

  const toggleLang = () => setLang(lang === 'bn' ? 'en' : 'bn');
  const toggleHighContrast = () => setHighContrast((v) => !v);
  const toggleLargeText = () => setLargeText((v) => !v);

  const districtLabel = (code: string) => {
    const found = lookups?.districts.find((d) => d.code === code);
    if (!found) return code;
    return lang === 'bn' ? found.name_bn : found.name_en;
  };

  const barrierLabel = (code: string) => {
    const found = lookups?.barriers.find((b) => b.code === code);
    if (!found) return code;
    return lang === 'bn' ? found.label_bn : found.label_en;
  };

  const needLabel = (code: string) => {
    const found = lookups?.need_types.find((n) => n.code === code);
    if (!found) return code;
    return lang === 'bn' ? found.label_bn : found.label_en;
  };

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        t: translations[lang],
        highContrast,
        toggleHighContrast,
        largeText,
        toggleLargeText,
        lookups,
        lookupsError,
        districtLabel,
        barrierLabel,
        needLabel,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
