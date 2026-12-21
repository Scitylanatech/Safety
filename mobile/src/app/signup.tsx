import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { EmailSignIn } from '@/components/EmailSignIn';
import { CountryPicker } from '@/components/CountryPicker';
import { SetupProgress } from '@/components/AppTour';
import { GenderPicker } from '@/components/GenderPicker';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { HoldToSos } from '@/components/HoldToSos';
import { LanguageCountry } from '@/components/LanguageCountry';
import { LegalLinks } from '@/components/LegalLinks';
import { Banner, Button, Card, Field, H1, H2, P, Screen } from '@/components/ui';
import { deviceRegion, useT } from '@/i18n';
import { accountFrom, signInWithGoogle, type SignInResult } from '@/lib/api';
import { countryOfPhone, DEFAULT_COUNTRY, normalizePhone } from '@/lib/countries';
import { uid } from '@/lib/util';
import { MIN_CONTACTS, useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

/**
 * Create an account: name, phone number and a verified email. Nothing else in the app opens until
 * all three are done (see the guards in _layout). Name and phone come before the email code, so
 * nobody can end up with an account that has no name.
 */
export default function SignUp() {
  const app = useApp();
  const t = useT();
  const { profile, account, contacts, watch } = app;
  const [name, setName] = useState(profile.name);
  const [gender, setGender] = useState(profile.gender);
  const [phone, setPhone] = useState(profile.phone ?? '');
  // Follows the country chosen at the top until a different one is picked for the number itself.
  const [pickedCountry, setPickedCountry] = useState(profile.phone ? countryOfPhone(profile.phone) : undefined);
  const phoneCountry = pickedCountry ?? profile.country ?? deviceRegion() ?? DEFAULT_COUNTRY;
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string>();

  // Already set up on this phone (before sign-up was required, or signed out): only the account is missing.
  const returning = profile.onboarded && contacts.length >= MIN_CONTACTS;
  const watchActive = !!watch && !watch.endedAt;
  const phoneE164 = normalizePhone(phone, phoneCountry);
  const nameOk = name.trim().length >= 2;
  const detailsOk = nameOk && !!phoneE164;

  const checkDetails = () => {
    setTouched(true);
    return detailsOk;
  };

  const complete = (finalName: string) => {
    app.setProfile({ name: finalName.trim(), gender, phone: phoneE164!, country: profile.country ?? deviceRegion() ?? DEFAULT_COUNTRY });
    router.replace('/'); // home sends new people on to set up their contacts
  };

  const onSignedIn = (r: SignInResult) => {
    setError(undefined);
    app.setAccount(accountFrom(r));
    // New phone, known account: bring the contacts back. Contacts already on this phone are kept.
    if (!returning && r.backup) {
      if (r.backup.contacts.length) app.setContacts(r.backup.contacts.map((c) => ({ ...c, id: uid() })));
      if (!gender && r.backup.gender) app.setProfile({ gender: r.backup.gender });
    }
    const finalName = nameOk ? name : r.backup?.name || r.user.google?.name || '';
    setName(finalName);
    if (finalName.trim().length >= 2 && phoneE164) complete(finalName);
    else setTouched(true); // Google before filling in the form: show what is still missing
  };

  const onGoogle = (credential: string) =>
    signInWithGoogle(credential, account.installId)
      .then(onSignedIn)
      .catch((e) => setError(e instanceof Error ? e.message : t('onb.signInFailed')));

  return (
    <Screen>
      {returning ? null : <SetupProgress step={1} />}
      <H1>{t(returning ? 'onb.finishSignUp' : 'signup.title')}</H1>
      <P muted>{t(returning ? 'onb.finishSignUpBody' : 'onb.accountHelp')}</P>

      {returning ? (
        <Card>
          <P style={{ textAlign: 'center', fontWeight: '700' }}>{t('onb.sosStill')}</P>
          <HoldToSos size={150} onTrigger={() => router.push({ pathname: '/sos', params: { trigger: 'button' } })} />
        </Card>
      ) : null}
      {/* A running timer must stay reachable, or contacts would get a false alert. */}
      {watchActive ? <Button title={t('home.watchCheckNow')} variant="secondary" onPress={() => router.push('/watch')} /> : null}

      <Card>
        <LanguageCountry />
      </Card>

      <Card>
        <Field
          label={t('onb.fullName')}
          value={name}
          onChangeText={setName}
          placeholder={t('onb.namePlaceholder')}
          autoCapitalize="words"
          autoComplete="name"
          maxLength={60}
          error={touched && !nameOk ? t('signup.nameError') : undefined}
          hint={t('onb.step1Help')}
        />
        <GenderPicker value={gender} onChange={setGender} />
        <View style={{ marginVertical: space(3) }}>
          <CountryPicker label={t('country.label')} value={phoneCountry} onChange={setPickedCountry} showName />
        </View>
        <Field
          label={t('onb.yourPhone')}
          value={phone}
          onChangeText={setPhone}
          placeholder={phoneCountry === 'NG' ? '0803 123 4567' : undefined}
          keyboardType="phone-pad"
          autoComplete="tel"
          error={touched && !phoneE164 ? t('onb.phoneError') : undefined}
          hint={t('onb.phoneHint')}
        />
      </Card>

      <Card>
        <H2>{t('onb.emailLabel')}</H2>
        {account.email ? (
          <>
            <Banner tone="success">{t('onb.emailVerified', { email: account.email })}</Banner>
            <Button title={t('common.continue')} onPress={() => checkDetails() && complete(name)} />
          </>
        ) : (
          <>
            <EmailSignIn onSignedIn={onSignedIn} beforeSend={checkDetails} />
            <GoogleSignInButton onCredential={onGoogle} />
          </>
        )}
        {touched && !detailsOk ? <Banner tone="danger">{t('signup.missing')}</Banner> : null}
        {error ? <Banner tone="danger">{error}</Banner> : null}
      </Card>
      {account.email ? null : (
        <Link href="/login" replace style={{ textAlign: 'center' }}>
          <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('login.link')}</Text>
        </Link>
      )}
      <LegalLinks agree />
    </Screen>
  );
}
