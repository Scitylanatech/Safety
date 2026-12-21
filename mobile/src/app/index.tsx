import { Redirect, router } from 'expo-router';
import { Linking, Pressable, Text, View } from 'react-native';
import { AppTour } from '@/components/AppTour';
import { HoldToSos } from '@/components/HoldToSos';
import { InstallButton } from '@/components/InstallButton';
import { ShareCard } from '@/components/ShareCard';
import { Banner, Button, Card, H2, P, Screen } from '@/components/ui';
import { useT } from '@/i18n';
import { emergencyFor } from '@/lib/countries';
import { situationLabel } from '@/lib/emergency';
import { hasHotspots, usePlan } from '@/lib/plan';
import { formatTime } from '@/lib/util';
import { isSignedUp, MIN_CONTACTS, useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

export default function Home() {
  const t = useT();
  const plan = usePlan();
  const app = useApp();
  const { profile, contacts, ride, watch, incident, account } = app;

  // New here: the landing page, then sign-up. Every account needs a name, phone number and verified
  // email, on every plan. Signed up but contacts or code word missing: on to setup.
  if (!isSignedUp({ profile, account })) return <Redirect href={profile.onboarded ? '/signup' : '/welcome'} />;
  if (!profile.onboarded || contacts.length < MIN_CONTACTS || !profile.codeWord) return <Redirect href="/onboarding" />;

  const rideActive = ride && !ride.endedAt;
  const watchActive = watch && !watch.endedAt;
  const watchOverdue = watchActive && !!watch.deadline && Date.now() > watch.deadline;
  const emergency = emergencyFor(profile.country).general;
  // First time on the home screen: walk through what each part does. Never over a live SOS, ride or watch.
  const showTour = !profile.tourDone && !rideActive && !watchActive && !(incident && !incident.resolvedAt);

  return (
    <Screen>
      <AppTour visible={showTour} onClose={() => app.setProfile({ tourDone: true })} />
      {incident && !incident.resolvedAt ? (
        <Card onPress={() => router.push('/sos')} style={{ backgroundColor: colors.redDark, borderColor: colors.red }}>
          <H2>{t('home.sosActiveTitle')}</H2>
          <P>{t('home.sosActiveBody')}</P>
        </Card>
      ) : null}

      <P muted>{t('home.greeting', { name: profile.name.split(' ')[0] })}</P>
      <HoldToSos onTrigger={() => router.push({ pathname: '/sos', params: { trigger: 'button' } })} />
      <P muted style={{ textAlign: 'center' }}>{t('home.sosHelp', { count: contacts.length })}</P>
      <Pressable accessibilityRole="link" onPress={() => router.push('/sos-test')} hitSlop={8} style={{ alignSelf: 'center' }}>
        <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('test.link')}</Text>
      </Pressable>

      <Text style={sectionLabel}>{t('home.sectionWatch')}</Text>
      <Card onPress={() => router.push('/watch')} style={watchOverdue ? { borderColor: colors.red } : undefined}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>{watchActive ? situationLabel(t, watch.situation) : t('home.watchFeelingUnsafe')}</H2>
          {watchActive ? (
            <Text style={{ color: watchOverdue ? colors.red : colors.mint, fontWeight: '700' }}>{watchOverdue ? t('home.watchCheckNow') : t('home.watchOn')}</Text>
          ) : null}
        </View>
        <P muted>
          {watchActive
            ? `${watch.deadline ? t('home.watchCheckBy', { time: formatTime(watch.deadline) }) : t('home.watchNoTimer')}${watch.listening ? t('home.listening') : ''}`
            : t('home.watchPitch')}
        </P>
        {!watchActive ? <Button title={t('home.startWatch')} variant="secondary" onPress={() => router.push('/watch')} style={{ marginTop: space(3) }} /> : null}
      </Card>

      <Text style={sectionLabel}>{t('home.sectionRide')}</Text>
      <Card onPress={() => router.push('/ride')}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>{rideActive ? t('home.rideOn') : t('home.rideGettingIn')}</H2>
          {rideActive ? <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('common.active')}</Text> : null}
        </View>
        <P muted>
          {rideActive
            ? `${t('home.rideStarted', { time: formatTime(ride.createdAt) })}${ride.plate ? ` · ${ride.plate}` : ''}${ride.listening ? t('home.listening') : ''}`
            : t('home.ridePitch')}
        </P>
        {!rideActive ? <Button title={t('home.startRide')} onPress={() => router.push('/ride/new')} style={{ marginTop: space(3) }} /> : null}
      </Card>

      <View style={{ flexDirection: 'row', gap: space(3) }}>
        <Card onPress={() => router.push('/report')} style={{ flex: 1 }}>
          <H2>{t('home.report')}</H2>
          <P muted>{t('home.reportSub')}</P>
        </Card>
        <Card onPress={() => router.push('/contacts')} style={{ flex: 1 }}>
          <H2>{t('home.contacts')}</H2>
          <P muted>{t('home.contactsCount', { count: contacts.length })}</P>
        </Card>
      </View>

      <Card onPress={() => router.push('/hotspots')} style={{ gap: space(1) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>🗺️ {t('hot.homeTitle')}</H2>
          {!hasHotspots(plan.plan) ? <Text style={{ color: colors.amber, fontWeight: '700' }}>🔒 {t('hot.silverGold')}</Text> : null}
        </View>
        <P muted>{t('hot.homeSub')}</P>
      </Card>

      <Card onPress={() => router.push('/quiz')} style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
        <Text style={{ fontSize: 28 }}>🧠</Text>
        <View style={{ flex: 1 }}>
          <H2>{t('quiz.title')}</H2>
          <P muted>{t('quiz.homeSub')}</P>
        </View>
        <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('quiz.play')}</Text>
      </Card>

      <InstallButton card />
      <ShareCard />

      <Button title={t('home.callEmergency', { number: emergency })} variant="ghost" onPress={() => Linking.openURL(`tel:${emergency}`)} />
      <Button title={t('home.settings')} variant="ghost" onPress={() => router.push('/settings')} />

      <Banner tone="warn">{t('home.tip')}</Banner>
    </Screen>
  );
}

const sectionLabel = { color: colors.muted, fontSize: 13, fontWeight: '700' as const, textTransform: 'uppercase' as const, letterSpacing: 0.5, marginTop: space(2) };
