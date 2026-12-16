import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';
import { Banner, Button, Card, Field, H2, P, Screen } from '@/components/ui';
import { API_URL } from '@/lib/api';
import { useApp } from '@/state/AppStore';

export default function Settings() {
  const app = useApp();
  const [name, setName] = useState(app.profile.name);
  const [codeWord, setCodeWord] = useState(app.profile.codeWord);
  const [saved, setSaved] = useState(false);
  const codeOk = codeWord.trim().replace(/\s+/g, '').length >= 3;

  return (
    <Screen>
      <Card>
        <Field label="Your name" value={name} onChangeText={(t) => (setName(t), setSaved(false))} />
        <Field
          label="Secret code word"
          value={codeWord}
          onChangeText={(t) => (setCodeWord(t), setSaved(false))}
          autoCapitalize="none"
          autoCorrect={false}
          error={!codeOk ? 'Use at least 3 letters' : undefined}
          hint="Say it during a ride to raise an SOS. Type it to cancel one."
        />
        <Button
          title={saved ? 'Saved ✓' : 'Save'}
          disabled={!codeOk || !name.trim()}
          onPress={() => {
            app.setProfile({ name: name.trim(), codeWord: codeWord.trim() });
            setSaved(true);
          }}
        />
      </Card>

      <Button title="Manage SOS contacts" variant="secondary" onPress={() => router.push('/contacts')} />

      {Platform.OS === 'web' ? (
        <Banner tone="warn">
          You are using the web version. Add it to your home screen for quick access. A browser stops recording when the
          screen locks or you switch apps; install the Android/iOS app for full background protection.
        </Banner>
      ) : null}

      <Card>
        <H2>Privacy</H2>
        <P muted>
          Your contacts, photos and recordings stay on this phone until you raise an SOS, share a ride or send a report.
          Then they are sent to the SafeNg server so your contacts can see them via a private link.
        </P>
        <P muted>Server: {API_URL || 'this website'}</P>
      </Card>
    </Screen>
  );
}
