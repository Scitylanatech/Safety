import { router } from 'expo-router';
import { NearbyCard } from '@/components/NearbyCard';
import { AppTour } from '@/components/AppTour';
import { LegalLinks } from '@/components/LegalLinks';
import { useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { Banner, Button, Card, Field, H2, P, Screen, Toggle } from '@/components/ui';
import { EmailSignIn } from '@/components/EmailSignIn';
import { CountryPicker } from '@/components/CountryPicker';
import { countryOfPhone, DEFAULT_COUNTRY, normalizePhone } from '@/lib/countries';
import { GenderPicker } from '@/components/GenderPicker';
import { ShareCard } from '@/components/ShareCard';
import { InstallButton } from '@/components/InstallButton';
import { DiscreetIcon } from '@/components/DiscreetIcon';
import { BackgroundLocationCard } from '@/components/BackgroundLocationCard';
import { GoogleSignInButton, googleSignOutLocal } from '@/components/GoogleSignInButton';
import { LanguageCountry } from '@/components/LanguageCountry';
import { useT } from '@/i18n';
import type { Key } from '@/i18n/en';
import { usePlan } from '@/lib/plan';
import { accountFrom, API_URL, setNewsletter, signInWithGoogle, signOutGoogle, type SignInResult } from '@/lib/api';
import { formatTime } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';
import { CONTACT_EMAIL } from '@/lib/contact';

export default function Settings() {
  const [tour, setTour] = useState(false);
  const app = useApp();
  const t = useT();
  const plan = usePlan();
  const [name, setName] = useState(app.profile.name);
  const [gender, setGender] = useState(app.profile.gender);
  const [phone, setPhone] = useState(app.profile.phone ?? '');
  const [phoneCountry, setPhoneCountry] = useState((app.profile.phone && countryOfPhone(app.profile.phone)) || app.profile.country || DEFAULT_COUNTRY);
  const phoneE164 = normalizePhone(phone, phoneCountry);
  const [saved, setSaved] = useState(false);
  const { account } = app;
  const [authBusy, setAuthBusy] = useState(false);
  const [newsMsg, setNewsMsg] = useState<string>();
  const toggleNewsletter = async (on: boolean) => {
    if (!account.token) return;
    setNewsMsg(undefined);
    app.setAccount({ newsletter: on });
    try {
      app.setAccount({ newsletter: (await setNewsletter(account.token, on)).newsletter });
    } catch {
      app.setAccount({ newsletter: !on });
      setNewsMsg(t('test.offline'));
    }
  };
  const [authMsg, setAuthMsg] = useState<string>();

  // Already set up on this phone, so keep local contacts; they get backed up automatically.
  const onSignedIn = (r: SignInResult) =>
    app.setAccount(accountFrom(r));

  const onGoogle = async (credential: string) => {
    setAuthBusy(true);
    setAuthMsg(undefined);
    try {
      onSignedIn(await signInWithGoogle(credential, account.installId));
    } catch (e) {
      setAuthMsg(e instanceof Error ? e.message : t('onb.signInFailed'));
    } finally {
      setAuthBusy(false);
    }
  };

  const onSignOut = async () => {
    setAuthBusy(true);
    try {
      const r = await signOutGoogle(account.installId, account.token);
      googleSignOutLocal();
      app.setAccount({ ...accountFrom(r), email: undefined, google: undefined, backupAt: undefined });
    } catch {
      setAuthMsg(t('set.signOutFailed'));
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <Screen>
      <Card>
        <LanguageCountry />
      </Card>

      <Card>
        <Field label={t('set.name')} value={name} onChangeText={(v) => (setName(v), setSaved(false))} />
        <GenderPicker value={gender} onChange={(g) => (setGender(g), setSaved(false))} />
        <View style={{ marginBottom: space(3) }}>
          <CountryPicker label={t('country.label')} value={phoneCountry} onChange={(c) => (setPhoneCountry(c), setSaved(false))} showName />
        </View>
        <Field
          label={t('onb.yourPhone')}
          value={phone}
          onChangeText={(v) => (setPhone(v), setSaved(false))}
          keyboardType="phone-pad"
          autoComplete="tel"
          error={!phoneE164 ? t('onb.phoneError') : undefined}
          hint={t('onb.phoneHint')}
        />
        <Button
          title={saved ? t('common.saved') : t('common.save')}
          disabled={!name.trim() || !phoneE164}
          onPress={() => {
            app.setProfile({ name: name.trim(), gender, phone: phoneE164 ?? undefined });
            setSaved(true);
          }}
        />
      </Card>

      <Card onPress={() => setTour(true)} style={{ gap: space(1) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>🧭 {t('tour.settingsTitle')}</H2>
          <Text style={{ color: colors.mint, fontWeight: '700' }}>›</Text>
        </View>
        <P muted>{t('tour.settingsBody')}</P>
      </Card>
      <AppTour visible={tour} onClose={() => setTour(false)} />

      <Card onPress={() => router.push('/voice')} style={{ gap: space(1) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>{t('set.voiceTitle')}</H2>
          <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('set.voiceLink')}</Text>
        </View>
        <P muted>{t('set.voiceBody', { phrase: app.profile.codeWord, times: app.profile.codeRepeat ?? 1 })}</P>
      </Card>

      <BackgroundLocationCard />

      <NearbyCard />

      <Card onPress={() => router.push('/sos-test')} style={{ gap: space(1) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>{t('set.testTitle')}</H2>
          <Text style={{ color: colors.mint, fontWeight: '700' }}>›</Text>
        </View>
        <P muted>{t('set.testBody')}</P>
      </Card>

      <Card onPress={() => router.push('/plans')} style={{ gap: space(1) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>
            {t('plan.settingsTitle')}: {t(`plan.name.${plan.plan}` as Key)}
          </H2>
          <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('plan.seePlans')}</Text>
        </View>
        {plan.paid && plan.until && !plan.family ? <P muted>{t('plan.yours', { plan: t(`plan.name.${plan.plan}` as Key), date: formatTime(plan.until) })}</P> : null}
        {plan.payCode ? <P muted>{t('plan.settingsBody', { code: plan.payCode })}</P> : null}
      </Card>

      <Card onPress={() => router.push('/donate')} style={{ gap: space(1) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>{t('set.supportTitle')} 💚</H2>
          <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('set.supportGo')}</Text>
        </View>
        <P muted>{t('set.supportBody')}</P>
      </Card>

      <Button title={t('set.manageContacts')} variant="secondary" onPress={() => router.push('/contacts')} />

      <InstallButton card />
      <DiscreetIcon />
      <ShareCard />

      <Card>
        <H2>{t('set.account')}</H2>
        {account.email ? (
          <>
            <P>{t('set.verified', { email: account.email })}</P>
            <P muted>{account.backupAt ? t('set.backedUpAt', { time: formatTime(account.backupAt) }) : t('set.backedUp')}</P>
            <Toggle label={t('set.newsletter')} hint={t('set.newsletterHint')} value={account.newsletter !== false} onChange={toggleNewsletter} />
            {newsMsg ? <Banner tone="danger">{newsMsg}</Banner> : null}
            <Button title={t('set.signOut')} variant="ghost" onPress={onSignOut} loading={authBusy} />
          </>
        ) : (
          <>
            <P muted>{t('set.accountHelp')}</P>
            <EmailSignIn onSignedIn={onSignedIn} />
            {authBusy ? <P muted>{t('set.signingIn')}</P> : <GoogleSignInButton onCredential={onGoogle} />}
          </>
        )}
        {authMsg ? <Banner tone="danger">{authMsg}</Banner> : null}
      </Card>

      {Platform.OS === 'web' ? (
        <Banner tone="warn">{t('set.web')}</Banner>
      ) : null}

      <Card>
        <H2>{t('set.privacy')}</H2>
        <P muted>{t('set.privacyBody')}</P>
        <P muted>{t('set.server', { server: API_URL || t('set.thisWebsite') })}</P>
        <LegalLinks style={{ textAlign: 'left', fontSize: 15 }} />
      </Card>
      <Card style={{ gap: space(1) }}>
        <H2>{t('set.contactTitle')}</H2>
        <P muted>{t('set.contactBody')}</P>
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)}>
          <Text style={{ color: colors.mint, fontWeight: '700', fontSize: 16 }}>{CONTACT_EMAIL}</Text>
        </Pressable>
      </Card>
    </Screen>
  );
}
