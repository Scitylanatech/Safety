import { useMemo } from 'react';
import type { Lang } from '@/lib/types';
import { useApp } from '@/state/AppStore';
import { af } from './af';
import { en, type Dict, type Key } from './en';
import { fr } from './fr';
import { setLang } from './locale';
import { sn } from './sn';
import { sw } from './sw';
import { zu } from './zu';

export type { Key };
export { LOCALES } from './locale';

export const LANGS: { key: Lang; name: string }[] = [
  { key: 'en', name: 'English' },
  { key: 'fr', name: 'Français' },
  { key: 'sw', name: 'Kiswahili' },
  { key: 'zu', name: 'isiZulu' },
  { key: 'af', name: 'Afrikaans' },
  { key: 'sn', name: 'chiShona' },
];

const DICTS: Record<Lang, Dict> = { en, fr, sw, zu, af, sn };

/** Language for speech recognition (code word). Shona isn't offered by phone recognisers, so it listens in English. */
export const SPEECH_LOCALES: Record<Lang, string> = { en: 'en-US', fr: 'fr-FR', sw: 'sw-KE', zu: 'zu-ZA', af: 'af-ZA', sn: 'en-US' };

function deviceLocale(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || 'en';
  } catch {
    return 'en';
  }
}

/** The phone's language if we support it, else English. */
export function deviceLang(): Lang {
  const code = deviceLocale().toLowerCase().split(/[-_]/)[0];
  return (LANGS.some((l) => l.key === code) ? code : 'en') as Lang;
}

/** The phone's region (e.g. "NG"), if it has one. */
export function deviceRegion(): string | undefined {
  const parts = deviceLocale().split(/[-_]/);
  const region = parts.find((p, i) => i > 0 && /^[A-Z]{2}$/.test(p));
  return region;
}

export type T = (key: Key, vars?: Record<string, string | number>) => string;

export function makeT(lang: Lang): T {
  const dict = DICTS[lang] ?? en;
  return (key, vars) => {
    let s = dict[key] ?? en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };
}

export function useLang(): Lang {
  const { profile } = useApp();
  return profile.lang ?? deviceLang();
}

/** Translation function for the user's language. */
export function useT(): T {
  const lang = useLang();
  setLang(lang);
  return useMemo(() => makeT(lang), [lang]);
}
