import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { Banner, Button, Card, H2, P, Screen } from '@/components/ui';
import { useLang, useT } from '@/i18n';
import { getSosTest, sendSosTest, type SosTestInfo, type SosTestResult } from '@/lib/api';
import { openSmsComposer } from '@/lib/sos';
import { formatTime } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

const JOIN_URL = 'https://www.safeng.ai';

/** Send a clearly marked test alert to your contacts (limited to 2 every 72 hours by the server). */
export default function SosTest() {
  const app = useApp();
  const t = useT();
  const lang = useLang();
  const [info, setInfo] = useState<SosTestInfo>();
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SosTestResult>();
  const [error, setError] = useState<string>();
  const total = app.contacts.length;
  const name = app.profile.name || 'A SafeNg user';
  const myEmail = app.account?.email ?? app.account?.google?.email;

  useEffect(() => {
    getSosTest().then(setInfo, () => {});
  }, []);

  const send = async () => {
    setSending(true);
    setError(undefined);
    try {
      const r = await sendSosTest({ name, contacts: app.contacts, lang, country: app.profile.country });
      setResult(r);
      setInfo({ left: r.left, max: r.max, nextAt: r.nextAt });
    } catch (e) {
      const body = (e as { body?: { error?: string; left?: number; max?: number; nextAt?: number | null } }).body;
      if (body?.error === 'test_limit') setInfo({ left: 0, max: body.max ?? 2, nextAt: body.nextAt ?? null });
      else setError(t('test.offline'));
    } finally {
      setSending(false);
    }
  };

  const used = info && info.left === 0;
  const message = result?.message ?? t('test.message', { name, url: JOIN_URL });

  return (
    <Screen>
      <Card style={{ gap: space(2) }}>
        <H2>{t('test.title')}</H2>
        <P muted>{t('test.body', { count: total })}</P>
      </Card>

      <Card style={{ gap: space(2) }}>
        <Text style={{ color: colors.muted, fontWeight: '700', textTransform: 'uppercase', fontSize: 12, letterSpacing: 0.5 }}>{t('test.previewLabel')}</Text>
        <P>{message}</P>
      </Card>

      {info ? (
        <P muted>{used && info.nextAt ? t('test.none', { time: formatTime(info.nextAt) }) : t('test.left', { max: info.max, left: info.left })}</P>
      ) : (
        <P muted>{t('test.left', { max: 2, left: 2 })}</P>
      )}

      {result ? (
        <Banner tone={result.sent === total ? 'success' : 'warn'}>
          {t('test.sent', { sent: result.sent, total })}
          {result.sent < total ? `\n${t('test.someMissed')}` : ''}
        </Banner>
      ) : null}
      {result?.self ? <P muted>{t('test.selfCopy', { email: myEmail ?? '' })}</P> : null}
      {!myEmail ? (
        <Pressable accessibilityRole="link" onPress={() => router.push('/settings')}>
          <P muted>
            {t('test.signInForCopy')} <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('nav.settings')} ›</Text>
          </P>
        </Pressable>
      ) : null}
      {error ? <Banner tone="danger">{error}</Banner> : null}

      <Button title={sending ? t('test.sending') : t('test.button')} onPress={send} disabled={sending || !total || !!used} />

      {result && result.sent < total ? (
        <>
          <Button title={t('test.textFromPhone')} variant="secondary" onPress={() => openSmsComposer(app.contacts.map((c) => c.phone), message).catch(() => {})} />
          <Button title={t('set.manageContacts')} variant="secondary" onPress={() => router.push('/contacts')} />
        </>
      ) : null}
    </Screen>
  );
}
