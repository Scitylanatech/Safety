// Web: Google's official "Sign in with Google" button (Google Identity Services).
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { getConfig } from '@/lib/api';
import { colors } from '@/theme';
import { P } from './ui';

type GoogleId = {
  initialize: (o: { client_id: string; callback: (r: { credential: string }) => void; auto_select?: boolean; ux_mode?: string }) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
  disableAutoSelect: () => void;
};
const gid = () => (window as unknown as { google?: { accounts: { id: GoogleId } } }).google?.accounts.id;

let gsiPromise: Promise<void> | undefined;
function loadGsi() {
  gsiPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gsiPromise = undefined;
      reject(new Error('Could not load Google sign-in'));
    };
    document.head.appendChild(s);
  });
  return gsiPromise;
}

export const googleSignInAvailable = true;

export function GoogleSignInButton({ onCredential }: { onCredential: (credential: string) => void }) {
  const [clientId, setClientId] = useState<string | null>();
  const [failed, setFailed] = useState(false);
  // On web, react-native-web renders a View as a DOM element; keep that element.
  const ref = useRef<HTMLElement | null>(null);
  const cb = useRef(onCredential);
  cb.current = onCredential;

  useEffect(() => {
    getConfig()
      .then((c) => setClientId(c.googleClientId))
      .catch(() => setClientId(null));
  }, []);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    loadGsi()
      .then(() => {
        const id = gid();
        const el = ref.current;
        if (cancelled || !id || !el) return;
        id.initialize({ client_id: clientId, callback: (r) => cb.current(r.credential), auto_select: false, ux_mode: 'popup' });
        id.renderButton(el, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', width: 280 });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  if (clientId === undefined) return <ActivityIndicator color={colors.muted} />;
  if (clientId === null) return <P muted>Google sign-in isn't switched on yet.</P>;
  if (failed) return <P muted>Couldn't load Google sign-in. Check your connection.</P>;
  return (
    <View
      ref={(node) => {
        ref.current = node as unknown as HTMLElement | null;
      }}
      style={{ minHeight: 44 }}
    />
  );
}

export function googleSignOutLocal() {
  gid()?.disableAutoSelect();
}
