import Constants from 'expo-constants';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { registerUser, saveBackup, setApiUser } from '@/lib/api';
import { MIN_CONTACTS, useApp } from '@/state/AppStore';

/**
 * Background sync, no UI:
 * - registers this install with the server once per launch (so admins can count users);
 * - for users with a verified email, backs up name + SOS contacts whenever they change.
 */
export function UserSync() {
  const app = useApp();
  const { account, profile, contacts, loaded } = app;
  const registered = useRef(false);

  useEffect(() => {
    setApiUser(account.userId);
  }, [account.userId]);

  useEffect(() => {
    if (!loaded || !profile.onboarded || !account.installId || registered.current) return;
    registered.current = true;
    registerUser({
      installId: account.installId,
      name: profile.name,
      platform: Platform.OS,
      contactsCount: contacts.length,
      appVersion: Constants.expoConfig?.version,
    })
      .then((r) => app.setAccount({ userId: r.userId, token: r.token, email: r.user.email, google: r.user.google }))
      .catch(() => {
        registered.current = false; // offline: try again on the next change
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, profile.onboarded, account.installId, contacts.length]);

  // Debounced backup. Only once setup is complete, so a half-filled onboarding form can
  // never overwrite a good backup with an empty contact list.
  const backupKey = JSON.stringify([profile.name, contacts]);
  useEffect(() => {
    if (!account.email || !account.token || !profile.onboarded || contacts.length < MIN_CONTACTS) return;
    const t = setTimeout(() => {
      saveBackup(account.token!, { name: profile.name, contacts })
        .then((r) => app.setAccount({ backupAt: r.at }))
        .catch(() => {});
    }, 2000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backupKey, account.email, account.token, profile.onboarded]);

  return null;
}
