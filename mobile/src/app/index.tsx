import { Redirect, router } from 'expo-router';
import { Linking, Text, View } from 'react-native';
import { HoldToSos } from '@/components/HoldToSos';
import { Banner, Button, Card, H2, P, Screen } from '@/components/ui';
import { MIN_CONTACTS, useApp } from '@/state/AppStore';
import { formatTime } from '@/lib/util';
import { colors, space } from '@/theme';

export default function Home() {
  const { profile, contacts, ride, incident } = useApp();

  if (!profile.onboarded || contacts.length < MIN_CONTACTS || !profile.codeWord) return <Redirect href="/onboarding" />;

  const rideActive = ride && !ride.endedAt;

  return (
    <Screen>
      {incident && !incident.resolvedAt ? (
        <Card onPress={() => router.push('/sos')} style={{ backgroundColor: colors.redDark, borderColor: colors.red }}>
          <H2>SOS is active</H2>
          <P>Tap to return to the SOS screen.</P>
        </Card>
      ) : null}

      <P muted>Hi {profile.name.split(' ')[0]}. Hold the button if you are in danger.</P>
      <HoldToSos onTrigger={() => router.push({ pathname: '/sos', params: { trigger: 'button' } })} />
      <P muted style={{ textAlign: 'center' }}>
        Alerts {contacts.length} contacts with your location and the 3 nearest police stations, then records audio for them.
      </P>

      <Card onPress={() => router.push('/ride')}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>{rideActive ? 'On a ride' : 'Getting into a car?'}</H2>
          {rideActive ? <Text style={{ color: colors.green, fontWeight: '700' }}>● Active</Text> : null}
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

      <Button title="Call emergency 112" variant="ghost" onPress={() => Linking.openURL('tel:112')} />
      <Button title="Settings" variant="ghost" onPress={() => router.push('/settings')} />

      <Banner tone="warn">
        One-chance tip: check the plate matches the app, never enter a car with passengers you did not expect, and sit
        near a door.
      </Banner>
    </Screen>
  );
}
