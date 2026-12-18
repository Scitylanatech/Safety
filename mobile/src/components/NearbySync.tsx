import { useEffect } from 'react';
import { useLang } from '@/i18n';
import { pingNearby } from '@/lib/nearby';
import { useApp } from '@/state/AppStore';

const EVERY_MS = 10 * 60_000;

/** For helpers in the shared security force: refresh their rough location while the app is open. No UI. */
export function NearbySync() {
  const { profile, account, loaded } = useApp();
  const lang = useLang();
  const on = loaded && profile.helpNearby && !!account.token;
  useEffect(() => {
    if (!on) return;
    const ping = () => pingNearby(account.token!, lang).catch(() => {});
    ping();
    const id = setInterval(ping, EVERY_MS);
    return () => clearInterval(id);
  }, [on, account.token, lang]);
  return null;
}
