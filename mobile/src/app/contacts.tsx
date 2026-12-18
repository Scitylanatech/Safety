import { router } from 'expo-router';
import { useState } from 'react';
import { ContactsEditor } from '@/components/ContactsEditor';
import { Banner, Button, Screen } from '@/components/ui';
import { useT } from '@/i18n';
import { MIN_CONTACTS, useApp } from '@/state/AppStore';

export default function Contacts() {
  const app = useApp();
  const t = useT();
  const [draft, setDraft] = useState(app.contacts);
  const changed = JSON.stringify(draft) !== JSON.stringify(app.contacts);
  const ok = draft.length >= MIN_CONTACTS;

  return (
    <Screen>
      <ContactsEditor contacts={draft} onChange={setDraft} />
      {!ok ? <Banner tone="danger">{t('contacts.keepMin', { min: MIN_CONTACTS })}</Banner> : null}
      <Button
        title={t('contacts.saveButton')}
        disabled={!ok || !changed}
        onPress={() => {
          app.setContacts(draft);
          router.back();
        }}
      />
      <Button title={t('contacts.test')} variant="secondary" disabled={changed} onPress={() => router.push('/sos-test')} />
    </Screen>
  );
}
