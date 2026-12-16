import { router } from 'expo-router';
import { useState } from 'react';
import { ContactsEditor } from '@/components/ContactsEditor';
import { Banner, Button, Screen } from '@/components/ui';
import { MIN_CONTACTS, useApp } from '@/state/AppStore';

export default function Contacts() {
  const app = useApp();
  const [draft, setDraft] = useState(app.contacts);
  const changed = JSON.stringify(draft) !== JSON.stringify(app.contacts);
  const ok = draft.length >= MIN_CONTACTS;

  return (
    <Screen>
      <ContactsEditor contacts={draft} onChange={setDraft} />
      {!ok ? <Banner tone="danger">You must keep at least {MIN_CONTACTS} SOS contacts.</Banner> : null}
      <Button
        title="Save contacts"
        disabled={!ok || !changed}
        onPress={() => {
          app.setContacts(draft);
          router.back();
        }}
      />
    </Screen>
  );
}
