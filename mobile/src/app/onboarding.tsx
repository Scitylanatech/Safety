import { router } from 'expo-router';
import { useState } from 'react';
import { SetupProgress } from '@/components/AppTour';
import { ContactsEditor } from '@/components/ContactsEditor';
import { codeWordValid } from '@/lib/util';
import { Banner, Button, Card, Field, H1, P, Screen } from '@/components/ui';
import { useT } from '@/i18n';
import { ensureLocationPermission } from '@/lib/location';
import { MIN_CONTACTS, useApp } from '@/state/AppStore';
import { View } from 'react-native';
import { space } from '@/theme';

/**
 * Setup after sign-up, one thing per screen: first the SOS contacts, then the code phrase.
 * The progress bar shows sign-up as step 1, so people always know how much is left.
 */
export default function Onboarding() {
  const app = useApp();
  const t = useT();
  const [codeWord, setCodeWord] = useState(app.profile.codeWord);
  const [contacts, setContacts] = useState(app.contacts);
  const [page, setPage] = useState<'contacts' | 'code'>('contacts');
  const [touched, setTouched] = useState(false);

  const codeOk = codeWordValid(codeWord);
  const contactsOk = contacts.length >= MIN_CONTACTS;
  const left = Math.max(0, MIN_CONTACTS - contacts.length);

  const next = () => {
    app.setContacts(contacts); // keep them even if the app is closed before the end
    setTouched(false);
    setPage('code');
  };

  const finish = async () => {
    setTouched(true);
    if (!contactsOk || !codeOk) return;
    app.setProfile({ codeWord: codeWord.trim(), onboarded: true });
    app.setContacts(contacts);
    await ensureLocationPermission().catch(() => {});
    router.replace('/'); // home starts the app tour the first time
  };

  if (page === 'contacts') {
    return (
      <Screen>
        <SetupProgress step={2} />
        {app.account.email ? <Banner tone="success">{t('onb.emailVerified', { email: app.account.email })}</Banner> : null}
        <H1>{t('setup.contactsTitle')}</H1>
        <P muted>{t('setup.contactsBody')}</P>
        <Card>
          <ContactsEditor contacts={contacts} onChange={setContacts} />
        </Card>
        {!contactsOk ? <Banner tone="info">{t(left === 1 ? 'setup.oneMore' : 'setup.moreNeeded', { count: left })}</Banner> : null}
        <Button title={t('setup.next')} onPress={next} disabled={!contactsOk} />
      </Screen>
    );
  }

  return (
    <Screen>
      <SetupProgress step={3} />
      <H1>{t('setup.codeTitle')}</H1>
      <P muted>{t('onb.step3Help')}</P>
      <Card>
        <Field
          label={t('onb.codeWord')}
          value={codeWord}
          onChangeText={setCodeWord}
          placeholder={t('onb.codePlaceholder')}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          onSubmitEditing={finish}
          error={touched && !codeOk ? t('onb.codeError') : undefined}
          hint={t('onb.codeHint')}
        />
      </Card>
      <View style={{ flexDirection: 'row', gap: space(3) }}>
        <Button title={t('tour.back')} variant="ghost" onPress={() => setPage('contacts')} style={{ flex: 1 }} />
        <Button title={t('onb.finish')} onPress={finish} disabled={touched && !codeOk} style={{ flex: 2 }} />
      </View>
    </Screen>
  );
}
