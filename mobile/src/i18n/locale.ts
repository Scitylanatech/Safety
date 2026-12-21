import type { Lang } from '@/lib/types';

/** Locale for dates and times. */
export const LOCALES: Record<Lang, string> = { en: 'en-GB', pcm: 'en-NG', fr: 'fr-FR', sw: 'sw-KE', zu: 'zu-ZA', af: 'af-ZA', sn: 'en-ZW' };

// formatTime() reads this, so dates follow the chosen language everywhere. Set by useT().
let currentLang: Lang = 'en';
export const getLang = () => currentLang;
export const setLang = (l: Lang) => {
  currentLang = l;
};
