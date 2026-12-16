import { Redirect, router } from 'expo-router';
import { Linking, Text, View } from 'react-native';
import { HoldToSos } from '@/components/HoldToSos';
import { ShareCard } from '@/components/ShareCard';
import { Banner, Button, Card, H2, P, Screen } from '@/components/ui';
import { MIN_CONTACTS, useApp } from '@/state/AppStore';
import { situationLabel } from '@/lib/emergency';
import { formatTime } from '@/lib/util';
import { colors, space } from '@/theme';

export default function Home() {
  const { profile, contacts, ride, watch, incident } = useApp();

  // New here: the landing page first. Set up but missing something: straight back to setup.
  if (!profile.onboarded) return <Redirect href="/welcome" />;
  if (contacts.length < MIN_CONTACTS || !profile.codeWord) return <Redirect href="/onboarding" />;

  const rideActive = ride && !ride.endedAt;
  const watchActive = watch && !watch.endedAt;
  const watchOverdue = watchActive && !!watch.deadline && Date.now() > watch.deadline;

  return (
    <Screen>
      {incident && !incident.resolvedAt ? (
        <Card onPress={() => router.push('/sos')} style={{ backgroundColor: colors.redDark, borderColor: colors.red }}>
          <H2>SOS is active</H2>
          <P>Tap to return to the SOS screen.</P>
        </Card>
      ) : null}

      <P muted>Hi {profile.name.split(' ')[0]}. In danger, anywhere, any time? Hold the button.</P>
      <HoldToSos onTrigger={() => router.push({ pathname: '/sos', params: { trigger: 'button' } })} />
      <P muted style={{ textAlign: 'center' }}>
        For any emergency: kidnapping, assault, domestic violence, robbery. Alerts {contacts.length} contacts with your
        location and the 3 nearest police stations, then records audio for them.
      </P>

      <Text style={sectionLabel}>Safety watch · anytime</Text>
      <Card onPress={() => router.push('/watch')} style={watchOverdue ? { borderColor: colors.red } : undefined}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>{watchActive ? situationLabel(watch.situation) : 'Feeling unsafe?'}</H2>
          {watchActive ? <Text style={{ color: watchOverdue ? colors.red : colors.mint, fontWeight: '700' }}>{watchOverdue ? '● Check in now' : '● On watch'}</Text> : null}
        </View>
        <P muted>
          {watchActive
            ? `${watch.deadline ? `Check in by ${formatTime(watch.deadline)}` : 'No check-in timer'}${watch.listening ? ' · listening for code word' : ''}`
            : 'Walking home, meeting someone new, a tense night at home: start a watch. Say your code word for help, and your contacts are texted if you miss a check-in.'}
        </P>
        {!watchActive ? <Button title="Start safety watch" variant="secondary" onPress={() => router.push('/watch')} style={{ marginTop: space(3) }} /> : null}
      </Card>

      <Text style={sectionLabel}>Ride check · commute & trips</Text>
      <Card onPress={() => router.push('/ride')}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>{rideActive ? 'On a ride' : 'Getting into a car?'}</H2>
          {rideActive ? <Text style={{ color: colors.mint, fontWeight: '700' }}>● Active</Text> : null}
        </View>
        <P muted>
          {rideActive
            ? `Started ${formatTime(ride.createdAt)}${ride.plate ? ` · ${ride.plate}` : ''}${ride.listening ? ' · listening for code word' : ''}`
            : 'Photograph the car, plate and driver BEFORE you enter. It takes 30 seconds.'}
        </P>
        {!rideActive ? <Button title="Start ride check" onPress={() => router.push('/ride/new')} style={{ marginTop: space(3) }} /> : null}
      </Card>

      <View style={{ flexDirection: 'row', gap: space(3) }}>
        <Card onPress={() => router.push('/report')} style={{ flex: 1 }}>
          <H2>Report</H2>
          <P muted>Crime with photos, audio & location</P>
        </Card>
        <Card onPress={() => router.push('/contacts')} style={{ flex: 1 }}>
          <H2>Contacts</H2>
          <P muted>{contacts.length} SOS contacts</P>
        </Card>
      </View>

      <ShareCard />

      <Button title="Call emergency 112" variant="ghost" onPress={() => Linking.openURL('tel:112')} />
      <Button title="Settings" variant="ghost" onPress={() => router.push('/settings')} />

      <Banner tone="warn">
        One-chance tip: check the plate matches the app, never enter a car with passengers you did not expect, and sit
        near a door.
      </Banner>
    </Screen>
  );
}

const sectionLabel = { color: colors.muted, fontSize: 13, fontWeight: '700' as const, textTransform: 'uppercase' as const, letterSpacing: 0.5, marginTop: space(2) };
