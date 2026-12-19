import Constants from 'expo-constants';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { isStandalone } from '@/lib/install';
import { accountFrom, registerUser, saveBackup, setApiUser } from '@/lib/api';
import { MIN_CONTACTS, useApp } from '@/state/AppStore';

/**
 * Background sync, no UI:
 * - registers this install with the server once per launch, from the very first open, so admins
 *   can count everyone who opened or downloaded the app, including those who have not finished setup;
 * - for users with a verified email, backs up name + SOS contacts whenever they change.
 */
export function UserSync() {
  const app = useApp();
  const { account, profile, contacts, loaded } = app;
  // What we last registered; re-register when it changes (e.g. gender edited in Settings).
  const registered = useRef<string | null>(null);

  useEffect(() => {
    setApiUser(account.userId);
  }, [account.userId]);

  useEffect(() => {
    const key = `${profile.gender ?? ''}|${profile.onboarded ? 1 : 0}|${profile.phone ?? ''}|${profile.name}`;
    if (!loaded || !account.installId || registered.current === key) return;
    registered.current = key;
    registerUser({
      installId: account.installId,
      name: profile.name,
      gender: profile.gender,
      platform: Platform.OS,
      contactsCount: contacts.length,
      appVersion: Constants.expoConfig?.version,
      onboarded: !!profile.onboarded,
      phone: profile.phone,
      installed: Platform.OS === 'web' ? !!isStandalone() : true,
    })
      .then((r) => app.setAccount(accountFrom(r)))
      .catch(() => {
        registered.current = null; // offline: try again on the next change
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, profile.onboarded, account.installId, contacts.length, profile.gender, profile.phone, profile.name]);

  // Debounced backup. Only once setup is complete, so a half-filled onboarding form can
  // never overwrite a good backup with an empty contact list.
  const backupKey = JSON.stringify([profile.name, profile.gender, profile.phone, contacts]);
  useEffect(() => {
    if (!account.email || !account.token || !profile.onboarded || contacts.length < MIN_CONTACTS) return;
    const t = setTimeout(() => {
      saveBackup(account.token!, { name: profile.name, gender: profile.gender, phone: profile.phone, contacts })
        .then((r) => app.setAccount({ backupAt: r.at }))
        .catch(() => {});
    }, 2000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backupKey, account.email, account.token, profile.onboarded]);

  return null;
}
