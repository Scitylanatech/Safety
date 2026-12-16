import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { Banner, Button, Card, Field, H2, P, Screen } from '@/components/ui';
import { EmailSignIn } from '@/components/EmailSignIn';
import { GenderPicker } from '@/components/GenderPicker';
import { ShareCard } from '@/components/ShareCard';
import { InstallButton } from '@/components/InstallButton';
import { GoogleSignInButton, googleSignOutLocal } from '@/components/GoogleSignInButton';
import { API_URL, signInWithGoogle, signOutGoogle, type SignInResult } from '@/lib/api';
import { formatTime } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';
import { CONTACT_EMAIL } from '@/lib/contact';

export default function Settings() {
  const app = useApp();
  const [name, setName] = useState(app.profile.name);
  const [gender, setGender] = useState(app.profile.gender);
  const [saved, setSaved] = useState(false);
  const { account } = app;
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState<string>();

  // Already set up on this phone, so keep local contacts; they get backed up automatically.
  const onSignedIn = (r: SignInResult) =>
    app.setAccount({ userId: r.userId, token: r.token, email: r.user.email, google: r.user.google });

  const onGoogle = async (credential: string) => {
    setAuthBusy(true);
    setAuthMsg(undefined);
    try {
      onSignedIn(await signInWithGoogle(credential, account.installId));
    } catch (e) {
      setAuthMsg(e instanceof Error ? e.message : 'Sign-in failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const onSignOut = async () => {
    setAuthBusy(true);
    try {
      const r = await signOutGoogle(account.installId, account.token);
      googleSignOutLocal();
      app.setAccount({ userId: r.userId, token: r.token, email: undefined, google: undefined, backupAt: undefined });
    } catch {
      setAuthMsg('Could not sign out. Check your connection and try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <Screen>
      <Card>
        <Field label="Your name" value={name} onChangeText={(t) => (setName(t), setSaved(false))} />
        <GenderPicker value={gender} onChange={(g) => (setGender(g), setSaved(false))} />
        <Button
          title={saved ? 'Saved ✓' : 'Save'}
          disabled={!name.trim()}
          onPress={() => {
            app.setProfile({ name: name.trim(), gender });
            setSaved(true);
          }}
        />
      </Card>

      <Card onPress={() => router.push('/voice')} style={{ gap: space(1) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>Voice alert</H2>
          <Text style={{ color: colors.mint, fontWeight: '700' }}>Set up & test ›</Text>
        </View>
        <P muted>
          Code phrase "{app.profile.codeWord}", said {(app.profile.codeRepeat ?? 1) === 1 ? 'once' : `${app.profile.codeRepeat} times`}. Say it during a ride or
          safety watch to raise an SOS. Type it to cancel one or to check in.
        </P>
      </Card>

      <Button title="Manage SOS contacts" variant="secondary" onPress={() => router.push('/contacts')} />

      <InstallButton card />
      <ShareCard />

      <Card>
        <H2>Account</H2>
        {account.email ? (
          <>
            <P>✓ Verified: {account.email}</P>
            <P muted>
              Your name and SOS contacts are backed up{account.backupAt ? ` (last ${formatTime(account.backupAt)})` : ''}, so you
              can restore them on a new phone. Your code word is never uploaded.
            </P>
            <Button title="Sign out" variant="ghost" onPress={onSignOut} loading={authBusy} />
          </>
        ) : (
          <>
            <P muted>Optional. Verify your email to back up your SOS contacts and restore them on a new phone.</P>
            <EmailSignIn onSignedIn={onSignedIn} />
            {authBusy ? <P muted>Signing in…</P> : <GoogleSignInButton onCredential={onGoogle} />}
          </>
        )}
        {authMsg ? <Banner tone="danger">{authMsg}</Banner> : null}
      </Card>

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
          Then they are sent to the SafeNg server so your contacts can see them via a private link. During an SOS or a
          missed check-in, the SafeNg team can see your contacts' names and numbers and may call or WhatsApp them.
        </P>
        <P muted>Server: {API_URL || 'this website'}</P>
      </Card>
      <Card style={{ gap: space(1) }}>
        <H2>Contact us</H2>
        <P muted>Questions, feedback or a problem with SafeNg? Email us.</P>
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)}>
          <Text style={{ color: colors.mint, fontWeight: '700', fontSize: 16 }}>{CONTACT_EMAIL}</Text>
        </Pressable>
      </Card>
    </Screen>
  );
}
