import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { EmailSignIn } from '@/components/EmailSignIn';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { LanguageCountry } from '@/components/LanguageCountry';
import { Banner, Card, H1, P, Screen } from '@/components/ui';
import { deviceRegion, useT } from '@/i18n';
import { accountFrom, signInWithGoogle, type SignInResult } from '@/lib/api';
import { countryOfPhone, DEFAULT_COUNTRY } from '@/lib/countries';
import { uid } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

/**
 * Log in to an existing account (e.g. after reinstalling the app or on a new phone): verify the
 * email, then bring back name, phone and SOS contacts from the account. The code phrase is never
 * stored on the server, so a new phone still asks for it once.
 */
export default function LogIn() {
  const app = useApp();
  const t = useT();
  const { profile, contacts, account } = app;
  const [error, setError] = useState<string>();

  const onSignedIn = (r: SignInResult) => {
    setError(undefined);
    app.setAccount(accountFrom(r));
    const b = r.backup;
    const name = profile.name.trim() || b?.name || r.user.google?.name || '';
    const phone = profile.phone || b?.phone;
    app.setProfile({
      name,
      ...(phone ? { phone, country: profile.country ?? countryOfPhone(phone) ?? deviceRegion() ?? DEFAULT_COUNTRY } : {}),
      ...(!profile.gender && b?.gender ? { gender: b.gender } : {}),
    });
    // Contacts already on this phone are kept; otherwise bring back the saved ones.
    if (!contacts.length && b?.contacts.length) app.setContacts(b.contacts.map((c) => ({ ...c, id: uid() })));
    // Home sends people on to whatever is still missing (code phrase, contacts); the sign-up
    // page asks for a name or phone the account does not have yet.
    router.replace(name.trim().length >= 2 && phone ? '/' : '/signup');
  };

  const onGoogle = (credential: string) =>
    signInWithGoogle(credential, account.installId)
      .then(onSignedIn)
      .catch((e) => setError(e instanceof Error ? e.message : t('onb.signInFailed')));

  return (
    <Screen>
      <H1>{t('login.title')}</H1>
      <P muted>{t('login.body')}</P>
      <Card>
        <LanguageCountry />
      </Card>
      <Card>
        <EmailSignIn onSignedIn={onSignedIn} />
        <GoogleSignInButton onCredential={onGoogle} />
        {error ? <Banner tone="danger">{error}</Banner> : null}
      </Card>
      <Link href="/signup" replace style={{ textAlign: 'center', marginTop: space(2) }}>
        <Text style={{ color: colors.mint, fontWeight: '600' }}>{t('login.toSignup')}</Text>
      </Link>
    </Screen>
  );
}
