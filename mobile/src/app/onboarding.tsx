import { router } from 'expo-router';
import { LegalLinks } from '@/components/LegalLinks';
import { useState } from 'react';
import { ContactsEditor } from '@/components/ContactsEditor';
import { AccountStep, ownPhone } from '@/components/AccountStep';
import { HoldToSos } from '@/components/HoldToSos';
import { accountFrom, signInWithGoogle, type SignInResult } from '@/lib/api';
import { codeWordValid, uid } from '@/lib/util';
import { Banner, Button, Card, Field, H1, H2, P, Screen } from '@/components/ui';
import { countryOfPhone } from '@/lib/countries';
import { GenderPicker } from '@/components/GenderPicker';
import { LanguageCountry } from '@/components/LanguageCountry';
import { deviceRegion, useT } from '@/i18n';
import { DEFAULT_COUNTRY } from '@/lib/countries';
import type { Gender } from '@/lib/types';
import { ensureLocationPermission } from '@/lib/location';
import { MIN_CONTACTS, useApp } from '@/state/AppStore';

export default function Onboarding() {
  const app = useApp();
  const t = useT();
  const [name, setName] = useState(app.profile.name);
  const [gender, setGender] = useState<Gender | undefined>(app.profile.gender);
  const [codeWord, setCodeWord] = useState(app.profile.codeWord);
  const [contacts, setContacts] = useState(app.contacts);
  const [touched, setTouched] = useState(false);
  const [phone, setPhone] = useState(app.profile.phone ?? '');
  const [phoneCountry, setPhoneCountry] = useState(
    (app.profile.phone && countryOfPhone(app.profile.phone)) || app.profile.country || deviceRegion() || DEFAULT_COUNTRY,
  );
  // Already set up before email and phone became required: just finish signing up.
  const returning = app.profile.onboarded && app.contacts.length >= MIN_CONTACTS;
  const [restoreMsg, setRestoreMsg] = useState<{ tone: 'success' | 'danger'; text: string }>();

  // Returning user on a new phone: verify email to bring back name + contacts.
  const onSignedIn = (r: SignInResult) => {
    app.setAccount(accountFrom(r));
    // Already set up on this phone: keep what is here (it gets backed up), just mark the email verified.
    if (r.backup?.contacts.length && !returning) {
      if (r.backup.name) setName(r.backup.name);
      if (r.backup.gender) setGender(r.backup.gender);
      if (r.backup.phone && !phone) setPhone(r.backup.phone);
      setContacts(r.backup.contacts.map((c) => ({ ...c, id: uid() })));
      setRestoreMsg({ tone: 'success', text: t('onb.restored', { count: r.backup.contacts.length }) });
    } else {
      if (!name && r.user.google?.name) setName(r.user.google.name);
      setRestoreMsg({ tone: 'success', text: t('onb.verified') });
    }
  };
  const onGoogle = (credential: string) =>
    signInWithGoogle(credential, app.account.installId)
      .then(onSignedIn)
      .catch((e) => setRestoreMsg({ tone: 'danger', text: e instanceof Error ? e.message : t('onb.signInFailed') }));

  const codeOk = codeWordValid(codeWord);
  const phoneE164 = ownPhone(phone, phoneCountry);
  const accountOk = !!app.account.email && !!phoneE164;
  const valid = accountOk && name.trim().length > 0 && contacts.length >= MIN_CONTACTS && codeOk;

  const finish = async () => {
    setTouched(true);
    if (!valid) return;
    app.setProfile({ name: name.trim(), gender, phone: phoneE164 ?? undefined, codeWord: codeWord.trim(), onboarded: true, country: app.profile.country ?? deviceRegion() ?? DEFAULT_COUNTRY });
    app.setContacts(contacts);
    await ensureLocationPermission().catch(() => {});
    router.replace('/');
  };

  return (
    <Screen>
      <H1>{returning ? t('onb.finishSignUp') : t('onb.title')}</H1>
      <P muted>{returning ? t('onb.finishSignUpBody') : t('onb.intro')}</P>
      {returning ? (
        <Card>
          <P style={{ textAlign: 'center', fontWeight: '700' }}>{t('onb.sosStill')}</P>
          <HoldToSos size={150} onTrigger={() => router.push({ pathname: '/sos', params: { trigger: 'button' } })} />
        </Card>
      ) : null}

      <Card>
        <H2>{t('lang.country')}</H2>
        <LanguageCountry />
      </Card>

      <Card>
        <H2>{t('onb.accountTitle')}</H2>
        <P muted>{t('onb.accountHelp')}</P>
        <AccountStep
          phone={phone}
          onPhone={setPhone}
          phoneCountry={phoneCountry}
          onPhoneCountry={setPhoneCountry}
          showErrors={touched}
          onSignedIn={onSignedIn}
          onGoogle={onGoogle}
        />
        {restoreMsg ? <Banner tone={restoreMsg.tone}>{restoreMsg.text}</Banner> : null}
      </Card>

      <Card>
        <H2>{t('onb.step1')}</H2>
        <P muted>{t('onb.step1Help')}</P>
        <Field label={t('onb.fullName')} value={name} onChangeText={setName} placeholder={t('onb.namePlaceholder')} autoCapitalize="words" />
        <GenderPicker value={gender} onChange={setGender} />
      </Card>

      <Card>
        <H2>{t('onb.step2')}</H2>
        <P muted>{t('onb.step2Help')}</P>
        <ContactsEditor contacts={contacts} onChange={setContacts} />
      </Card>

      <Card>
        <H2>{t('onb.step3')}</H2>
        <P muted>{t('onb.step3Help')}</P>
        <Field
          label={t('onb.codeWord')}
          value={codeWord}
          onChangeText={setCodeWord}
          placeholder={t('onb.codePlaceholder')}
          autoCapitalize="none"
          autoCorrect={false}
          error={touched && !codeOk ? t('onb.codeError') : undefined}
          hint={t('onb.codeHint')}
        />
      </Card>

      {touched && !valid ? <Banner tone="danger">{t('onb.missing')}</Banner> : null}
      <LegalLinks agree />
      <Button title={t('onb.finish')} onPress={finish} disabled={touched && !valid} />
    </Screen>
  );
}
