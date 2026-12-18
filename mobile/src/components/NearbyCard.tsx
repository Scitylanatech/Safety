import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useLang, useT } from '@/i18n';
import type { NearbyState } from '@/lib/api';
import { joinNearby, leaveNearby, pushPermission, pushSupported } from '@/lib/nearby';
import { usePlan } from '@/lib/plan';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';
import { Banner, Card, H2, P, Toggle } from './ui';

/** Settings: join SafeNg's shared security force ("Help people near me"). */
export function NearbyCard() {
  const app = useApp();
  const t = useT();
  const lang = useLang();
  const plan = usePlan();
  const on = !!app.profile.helpNearby;
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<NearbyState>();
  const [error, setError] = useState<string>();
  const signedIn = !!(app.account.email ?? app.account.google?.email);

  const toggle = async (next: boolean) => {
    if (!app.account.token) return setError(t('test.offline'));
    setBusy(true);
    setError(undefined);
    try {
      if (next) {
        setState(await joinNearby(app.account.token, lang));
        app.setProfile({ helpNearby: true });
      } else {
        await leaveNearby(app.account.token);
        app.setProfile({ helpNearby: false });
        setState(undefined);
      }
    } catch {
      setError(t('test.offline'));
    } finally {
      setBusy(false);
    }
  };

  const blocked = pushPermission() === 'denied';
  return (
    <Card style={{ gap: space(2) }}>
      <H2>{t('nearby.title')}</H2>
      <P>{t('nearby.pitch')}</P>
      <Toggle label={t('nearby.toggle')} hint={t('nearby.toggleHint')} value={on} onChange={busy ? () => {} : toggle} />
      {on ? (
        <View style={{ gap: space(1) }}>
          <P muted>
            {pushSupported() && !blocked && (state?.push ?? pushPermission() === 'granted') ? t('nearby.pushOn') : blocked ? t('nearby.pushBlocked') : t('nearby.pushOff')}
          </P>
          <P muted>{signedIn ? t('nearby.emailOn') : t('nearby.emailOff')}</P>
        </View>
      ) : null}
      {error ? <Banner tone="danger">{error}</Banner> : null}
      <Pressable accessibilityRole="link" onPress={() => router.push('/plans')}>
        <P muted>
          {plan.plan === 'gold' ? t('nearby.goldYou') : t('nearby.goldOnly')} <Text style={{ color: colors.mint, fontWeight: '700' }}>{plan.plan === 'gold' ? '' : t('plan.seePlans')}</Text>
        </P>
      </Pressable>
    </Card>
  );
}
