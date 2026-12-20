import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { startEmailSignIn, verifyEmailCode, type SignInResult } from '@/lib/api';
import { useT } from '@/i18n';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';
import { Banner, Button, Field, P } from './ui';

/** Two steps: enter email -> we email a 6-digit code -> enter it. `beforeSend` can hold the code back (return false). */
export function EmailSignIn({ onSignedIn, beforeSend }: { onSignedIn: (r: SignInResult) => void; beforeSend?: () => boolean }) {
  const { account } = useApp();
  const t = useT();
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const send = async () => {
    if (beforeSend && !beforeSend()) return;
    setBusy(true);
    setError(undefined);
    try {
      const r = await startEmailSignIn(email.trim(), account.installId);
      setStep('code');
      setCode('');
      setResendIn(r.resendIn);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('email.sendFailed'));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    setError(undefined);
    try {
      onSignedIn(await verifyEmailCode(email.trim(), code, account.installId));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('email.verifyFailed'));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'email') {
    return (
      <View>
        <Field
          label={t('email.address')}
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          onSubmitEditing={send}
        />
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <Button title={t('email.send')} onPress={send} loading={busy} disabled={!/^\S+@\S+\.\S+$/.test(email.trim())} style={{ marginTop: space(2) }} />
      </View>
    );
  }

  return (
    <View>
      <P muted>{t('email.sentTo', { email: email.trim() })}</P>
      <Field
        label={t('email.code')}
        value={code}
        onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
        placeholder="123456"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        onSubmitEditing={verify}
      />
      {error ? <Banner tone="danger">{error}</Banner> : null}
      <Button title={t('email.verify')} variant="success" onPress={verify} loading={busy} disabled={code.length !== 6} style={{ marginTop: space(2) }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space(3) }}>
        <Pressable onPress={() => (setStep('email'), setError(undefined))} hitSlop={8}>
          <Text style={{ color: colors.mint }}>{t('email.change')}</Text>
        </Pressable>
        <Pressable onPress={send} disabled={resendIn > 0 || busy} hitSlop={8}>
          <Text style={{ color: resendIn > 0 ? colors.muted : colors.mint }}>{resendIn > 0 ? t('email.resendIn', { s: resendIn }) : t('email.resend')}</Text>
        </Pressable>
      </View>
    </View>
  );
}
