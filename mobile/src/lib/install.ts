import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

// "Install the app" for the web version. Chrome/Edge on Android (and desktop) fire `beforeinstallprompt`
// once, early, so we catch it as soon as this module loads and keep it until the user taps Install.
// iPhone Safari has no such event: there we show the Share → Add to Home Screen steps instead.

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

const web = Platform.OS === 'web' && typeof window !== 'undefined';
let deferred: PromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (web) {
  // An offer caught by the inline script in public/index.html before this module loaded.
  const early = (window as Window & { __installPrompt?: PromptEvent }).__installPrompt;
  if (early) deferred = early;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we show our own button instead of the browser's mini-bar
    deferred = e as PromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installedNow = true;
    notify();
  });
}

const ua = () => (web ? navigator.userAgent : '');
const isIos = () => /iPhone|iPad|iPod/.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1);
const isAndroid = () => /Android/.test(ua());
/** Chrome on any device (CriOS is Chrome on iPhone). Not Edge, Samsung Internet or Opera, which also say "Chrome". */
const isChrome = () => /CriOS|Chrome\//.test(ua()) && !/Edg|SamsungBrowser|OPR|OPiOS|EdgiOS/.test(ua());
export const isStandalone = () =>
  web && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

export type InstallState = {
  /** Running as the native app, or already installed to the home screen: nothing to offer. */
  installed: boolean;
  /** The browser can show its own install dialog. */
  canPrompt: boolean;
  device: 'ios' | 'android' | 'desktop';
  chrome: boolean;
  prompt: () => Promise<boolean>;
};

export function useInstall(): InstallState {
  const [, rerender] = useState(0);
  useEffect(() => {
    const l = () => rerender((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return {
    installed: !web || installedNow || isStandalone(),
    canPrompt: !!deferred,
    device: isIos() ? 'ios' : isAndroid() ? 'android' : 'desktop',
    chrome: isChrome(),
    prompt: async () => {
      const e = deferred;
      if (!e) return false;
      deferred = null; // the event can only be used once
      await e.prompt();
      const { outcome } = await e.userChoice;
      notify();
      return outcome === 'accepted';
    },
  };
}
