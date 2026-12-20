import { router } from 'expo-router';
import { useState } from 'react';
import { ContactsEditor } from '@/components/ContactsEditor';
import { codeWordValid } from '@/lib/util';
import { Banner, Button, Card, Field, H1, H2, P, Screen } from '@/components/ui';
import { useT } from '@/i18n';
import { ensureLocationPermission } from '@/lib/location';
import { MIN_CONTACTS, useApp } from '@/state/AppStore';

export default function Onboarding() {
  const app = useApp();
  const t = useT();
  const [codeWord, setCodeWord] = useState(app.profile.codeWord);
  const [contacts, setContacts] = useState(app.contacts);
  const [touched, setTouched] = useState(false);

  const codeOk = codeWordValid(codeWord);
  const valid = contacts.length >= MIN_CONTACTS && codeOk;

  const finish = async () => {
    setTouched(true);
    if (!valid) return;
    app.setProfile({ codeWord: codeWord.trim(), onboarded: true });
    app.setContacts(contacts);
    await ensureLocationPermission().catch(() => {});
    router.replace('/');
  };

  return (
    <Screen>
      <H1>{t('onb.title')}</H1>
      <P muted>{t('onb.intro')}</P>
      {app.account.email ? <Banner tone="success">{t('onb.emailVerified', { email: app.account.email })}</Banner> : null}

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
      <Button title={t('onb.finish')} onPress={finish} disabled={touched && !valid} />
    </Screen>
  );
}
