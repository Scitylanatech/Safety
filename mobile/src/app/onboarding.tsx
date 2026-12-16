import { router } from 'expo-router';
import { useState } from 'react';
import { ContactsEditor } from '@/components/ContactsEditor';
import { EmailSignIn } from '@/components/EmailSignIn';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { signInWithGoogle, type SignInResult } from '@/lib/api';
import { codeWordValid, uid } from '@/lib/util';
import { Banner, Button, Card, Field, H1, H2, P, Screen } from '@/components/ui';
import { GenderPicker } from '@/components/GenderPicker';
import type { Gender } from '@/lib/types';
import { ensureLocationPermission } from '@/lib/location';
import { MIN_CONTACTS, useApp } from '@/state/AppStore';

export default function Onboarding() {
  const app = useApp();
  const [name, setName] = useState(app.profile.name);
  const [gender, setGender] = useState<Gender | undefined>(app.profile.gender);
  const [codeWord, setCodeWord] = useState(app.profile.codeWord);
  const [contacts, setContacts] = useState(app.contacts);
  const [touched, setTouched] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState<{ tone: 'success' | 'danger'; text: string }>();

  // Returning user on a new phone: verify email to bring back name + contacts.
  const onSignedIn = (r: SignInResult) => {
    app.setAccount({ userId: r.userId, token: r.token, email: r.user.email, google: r.user.google });
    if (r.backup?.contacts.length) {
      if (r.backup.name) setName(r.backup.name);
      if (r.backup.gender) setGender(r.backup.gender);
      setContacts(r.backup.contacts.map((c) => ({ ...c, id: uid() })));
      setRestoreMsg({ tone: 'success', text: `Welcome back! Restored ${r.backup.contacts.length} contacts. Set your code word to finish.` });
    } else {
      if (!name && r.user.google?.name) setName(r.user.google.name);
      setRestoreMsg({ tone: 'success', text: 'Email verified. Your contacts will be backed up once you finish setup.' });
    }
  };
  const onGoogle = (credential: string) =>
    signInWithGoogle(credential, app.account.installId)
      .then(onSignedIn)
      .catch((e) => setRestoreMsg({ tone: 'danger', text: e instanceof Error ? e.message : 'Sign-in failed' }));

  const codeOk = codeWordValid(codeWord);
  const valid = name.trim().length > 0 && contacts.length >= MIN_CONTACTS && codeOk;

  const finish = async () => {
    setTouched(true);
    if (!valid) return;
    app.setProfile({ name: name.trim(), gender, codeWord: codeWord.trim(), onboarded: true });
    app.setContacts(contacts);
    await ensureLocationPermission().catch(() => {});
    router.replace('/');
  };

  return (
    <Screen>
      <H1>Stay safe on every ride</H1>
      <P muted>Three quick steps. Your contacts are only messaged when you raise an SOS or share a ride.</P>

      {!app.account.email ? (
        <Card>
          <H2>Used SafeNg before?</H2>
          <P muted>Optional: verify your email to restore your contacts. New here? Skip this and start at step 1.</P>
          <EmailSignIn onSignedIn={onSignedIn} />
          <GoogleSignInButton onCredential={onGoogle} />
        </Card>
      ) : null}
      {restoreMsg ? <Banner tone={restoreMsg.tone}>{restoreMsg.text}</Banner> : null}

      <Card>
        <H2>1. Your name</H2>
        <P muted>Shown in the SOS message your contacts receive.</P>
        <Field label="Full name" value={name} onChangeText={setName} placeholder="e.g. Ada Okafor" autoCapitalize="words" />
        <GenderPicker value={gender} onChange={setGender} />
      </Card>

      <Card>
        <H2>2. SOS contacts</H2>
        <P muted>3 are required, up to 5 allowed. Pick people who will answer at any hour.</P>
        <ContactsEditor contacts={contacts} onChange={setContacts} />
      </Card>

      <Card>
        <H2>3. Secret code phrase</H2>
        <P muted>
          During a ride or safety watch, saying this word out loud raises an SOS without touching your phone. Choose something you would
          not say by accident, but can say naturally, e.g. "pineapple" or "uncle Tunde".
        </P>
        <Field
          label="Code word or phrase"
          value={codeWord}
          onChangeText={setCodeWord}
          placeholder="e.g. pineapple, or uncle Tunde"
          autoCapitalize="none"
          autoCorrect={false}
          error={touched && !codeOk ? 'Use 1 to 3 words, at least 3 letters' : undefined}
          hint="Up to 3 words. You will also need it to cancel an SOS. Test it any time in Settings → Voice alert."
        />
      </Card>

      {touched && !valid ? <Banner tone="danger">Please add your name, at least 3 contacts and a code word.</Banner> : null}
      <Button title="Finish setup" onPress={finish} disabled={touched && !valid} />
    </Screen>
  );
}
