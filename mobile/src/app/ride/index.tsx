import { VoiceStatus } from '@/components/VoiceStatus';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { StampedPhoto } from '@/components/MediaImage';
import { Banner, Button, Card, H2, P, Screen, Toggle } from '@/components/ui';
import { syncRide } from '@/lib/rideUpload';
import { openSmsComposer } from '@/lib/sos';
import { formatTime, mapsLink } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

function confirm(title: string, message: string, ok: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: ok, onPress: onOk }]);
}

export default function RideScreen() {
  const app = useApp();
  const { ride } = app;
  const [retrying, setRetrying] = useState(false);

  if (!ride) {
    return (
      <Screen>
        <H2>No ride yet</H2>
        <P muted>
          Before you enter any bus, taxi, keke or ride-hail car, take 30 seconds to photograph the car, its plate and the
          driver. If something goes wrong, your SOS contacts get these photos automatically.
        </P>
        <Button title="Start ride check" onPress={() => router.push('/ride/new')} />
      </Screen>
    );
  }

  const active = !ride.endedAt;

  return (
    <Screen>
      <Banner tone="success">
        🔒 These photos are locked for your safety. They can't be deleted, and will only be replaced when you start your next ride.
      </Banner>

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <H2>{active ? 'Current ride' : 'Last ride'}</H2>
          <Text style={{ color: active ? colors.mint : colors.muted, fontWeight: '700' }}>{active ? '● Active' : 'Ended'}</Text>
        </View>
        <P muted>
          Started {formatTime(ride.createdAt)}
          {ride.endedAt ? ` · ended ${formatTime(ride.endedAt)}` : ''}
        </P>
        {ride.plate ? <P>Plate: {ride.plate}</P> : null}
        {ride.notes ? <P>{ride.notes}</P> : null}
        {ride.startLocation ? <P muted>Pickup: {ride.startLocation.address ?? mapsLink(ride.startLocation)}</P> : null}
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(3), justifyContent: 'space-between' }}>
        {ride.photos.map((p) => (
          <StampedPhoto key={p.kind} uri={p.uri} label={p.label} takenAt={p.takenAt} location={p.location} />
        ))}
      </View>

      <Card>
        {ride.serverId ? (
          <P muted>✓ Backed up to SafeNg. Your contacts will see these photos if you raise an SOS.</P>
        ) : ride.uploadError ? (
          <>
            <P style={{ color: colors.amber }}>Not backed up yet: {ride.uploadError}</P>
            <Button
              title="Retry upload"
              variant="secondary"
              loading={retrying}
              onPress={async () => {
                setRetrying(true);
                await syncRide(ride, app.profile.name, app.contacts, false, app.updateRide);
                setRetrying(false);
              }}
              style={{ marginTop: space(2) }}
            />
          </>
        ) : (
          <P muted>Uploading photos…</P>
        )}
        {ride.shareUrl ? (
          <Button
            title="Text ride link to contacts"
            variant="secondary"
            style={{ marginTop: space(3) }}
            onPress={() =>
              openSmsComposer(
                app.contacts.map((c) => c.phone),
                `I'm on a ride${ride.plate ? ` (plate ${ride.plate})` : ''}. Car & driver photos: ${ride.shareUrl}`,
              )
            }
          />
        ) : null}
      </Card>

      {active ? (
        <Card>
          <Toggle
            label={`Listen for "${app.profile.codeWord}"`}
            hint={
              Platform.OS === 'web'
                ? 'In a browser this only works while SafeNg stays open on screen.'
                : 'Say your code word to raise an SOS without touching the phone.'
            }
            value={ride.listening}
            onChange={(v) => app.updateRide({ listening: v })}
          />
          {ride.listening ? <VoiceStatus /> : null}
          <Button title="I've arrived safely, end ride" variant="success" onPress={() => app.updateRide({ endedAt: Date.now(), listening: false })} />
        </Card>
      ) : null}

      <Button
        title="Start a new ride"
        onPress={() =>
          confirm(
            'Start a new ride?',
            'Your previous ride photos will be replaced by the new ones.',
            'Continue',
            () => router.push('/ride/new'),
          )
        }
      />
    </Screen>
  );
}
