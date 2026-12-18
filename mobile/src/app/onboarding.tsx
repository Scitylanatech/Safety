import { router } from 'expo-router';
import { LegalLinks } from '@/components/LegalLinks';
import { useState } from 'react';
import { ContactsEditor } from '@/components/ContactsEditor';
import { EmailSignIn } from '@/components/EmailSignIn';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { accountFrom, signInWithGoogle, type SignInResult } from '@/lib/api';
import { codeWordValid, uid } from '@/lib/util';
import { Banner, Button, Card, Field, H1, H2, P, Screen } from '@/components/ui';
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
  const [restoreMsg, setRestoreMsg] = useState<{ tone: 'success' | 'danger'; text: string }>();

  // Returning user on a new phone: verify email to bring back name + contacts.
  const onSignedIn = (r: SignInResult) => {
    app.setAccount(accountFrom(r));
    if (r.backup?.contacts.length) {
      if (r.backup.name) setName(r.backup.name);
      if (r.backup.gender) setGender(r.backup.gender);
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
  const valid = name.trim().length > 0 && contacts.length >= MIN_CONTACTS && codeOk;

  const finish = async () => {
    setTouched(true);
    if (!valid) return;
    app.setProfile({ name: name.trim(), gender, codeWord: codeWord.trim(), onboarded: true, country: app.profile.country ?? deviceRegion() ?? DEFAULT_COUNTRY });
    app.setContacts(contacts);
    await ensureLocationPermission().catch(() => {});
    router.replace('/');
  };

  return (
    <Screen>
      <H1>{t('onb.title')}</H1>
      <P muted>{t('onb.intro')}</P>

      <Card>
        <H2>{t('lang.country')}</H2>
        <LanguageCountry />
      </Card>

      {!app.account.email ? (
        <Card>
          <H2>{t('onb.usedBefore')}</H2>
          <P muted>{t('onb.usedBeforeHelp')}</P>
          <EmailSignIn onSignedIn={onSignedIn} />
          <GoogleSignInButton onCredential={onGoogle} />
        </Card>
      ) : null}
      {restoreMsg ? <Banner tone={restoreMsg.tone}>{restoreMsg.text}</Banner> : null}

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
