import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraCapture } from '@/components/CameraCapture';
import { StampedPhoto } from '@/components/MediaImage';
import { Banner, Button, Card, Field, H1, P, Screen, Toggle } from '@/components/ui';
import { getFix, withAddress } from '@/lib/location';
import { persistMedia } from '@/lib/media';
import { prefetchStations } from '@/lib/police';
import { syncRide } from '@/lib/rideUpload';
import type { GeoPoint, Ride, RidePhoto, RidePhotoKind } from '@/lib/types';
import { uid } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

const STEPS: { kind: RidePhotoKind; label: string; title: string; instructions: string; required: boolean }[] = [
  {
    kind: 'exterior',
    label: 'Car (outside)',
    title: '1 of 4 · The whole car',
    instructions: 'Stand back so the colour, make and number plate are all in one shot. Do this BEFORE you get in.',
    required: true,
  },
  {
    kind: 'plate',
    label: 'Number plate',
    title: '2 of 4 · Number plate close-up',
    instructions: 'Get close enough that every letter and number is readable.',
    required: true,
  },
  {
    kind: 'driver',
    label: 'Driver',
    title: '3 of 4 · The driver',
    instructions: "The driver's face, or their ID badge. You can take it through the window.",
    required: false,
  },
  {
    kind: 'interior',
    label: 'Dashboard / interior',
    title: '4 of 4 · Something identifiable inside',
    instructions: 'Dashboard, driver ID card, ride-app details, or other passengers.',
    required: false,
  },
];

type Shot = Omit<RidePhoto, 'uri'> & { tempUri: string };

export default function NewRide() {
  const app = useApp();
  const [step, setStep] = useState(0);
  const [shots, setShots] = useState<Shot[]>([]);
  const [plate, setPlate] = useState('');
  const [notes, setNotes] = useState('');
  const [listening, setListening] = useState(true);
  const [notify, setNotify] = useState(true);
  const [saving, setSaving] = useState(false);
  const lastFix = useRef<GeoPoint | undefined>(undefined);

  // Warm up GPS so each photo can be stamped with a location without waiting.
  useEffect(() => {
    getFix({ timeoutMs: 15000 }).then((p) => p && (lastFix.current = p));
  }, []);

  const current = STEPS[step];
  const hasIdentifier = shots.some((s) => s.kind === 'driver' || s.kind === 'interior');

  if (current) {
    // You may skip the driver shot or the interior shot, but not both.
    const canSkip = !current.required && (current.kind === 'driver' || hasIdentifier);
    return (
      <CameraCapture
        key={current.kind}
        title={current.title}
        instructions={canSkip || current.required ? current.instructions : `${current.instructions} Required, because you skipped the driver photo.`}
        onCancel={() => router.back()}
        onSkip={canSkip ? () => setStep(step + 1) : undefined}
        onCapture={(tempUri) => {
          const shot = { kind: current.kind, label: current.label, tempUri, takenAt: Date.now(), location: lastFix.current };
          setShots((s) => [...s.filter((x) => x.kind !== current.kind), shot]);
          setStep(step + 1);
          getFix({ fast: true, timeoutMs: 4000 }).then((p) => p && (lastFix.current = p));
        }}
      />
    );
  }

  const save = async () => {
    setSaving(true);
    try {
      const id = uid();
      let startLocation = lastFix.current ?? (await getFix({ fast: true, timeoutMs: 5000 }));
      if (startLocation) startLocation = await withAddress(startLocation);

      const photos: RidePhoto[] = [];
      for (const [i, s] of shots.entries()) {
        const uri = await persistMedia(s.tempUri, `rides/${id}`, `${i}-${s.kind}.jpg`);
        photos.push({ kind: s.kind, label: s.label, uri, takenAt: s.takenAt, location: s.location });
      }

      const ride: Ride = {
        id,
        createdAt: Date.now(),
        photos,
        plate: plate.trim().toUpperCase() || undefined,
        notes: notes.trim() || undefined,
        startLocation,
        listening,
      };
      await app.startRide(ride);
      if (startLocation) prefetchStations(startLocation);
      syncRide(ride, app.profile.name, app.contacts, notify, app.updateRide);
      router.replace('/ride');
    } catch (e) {
      setSaving(false);
      alert('Could not save the photos: ' + (e instanceof Error ? e.message : String(e)));
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Screen>
        <H1>Ride details</H1>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(3), justifyContent: 'space-between' }}>
          {shots.map((s) => (
            <StampedPhoto key={s.kind} uri={s.tempUri} label={s.label} takenAt={s.takenAt} location={s.location} />
          ))}
        </View>
        <Button title="Retake photos" variant="ghost" onPress={() => setStep(0)} />

        <Card>
          <Field label="Plate number (optional)" value={plate} onChangeText={setPlate} placeholder="e.g. LSD 123 XY" autoCapitalize="characters" />
          <Field label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Car colour, route, driver name…" multiline />
          <Toggle
            label={`Listen for "${app.profile.codeWord}"`}
            hint="Say your code word during the ride to raise an SOS hands-free. Uses the microphone."
            value={listening}
            onChange={setListening}
          />
          <Toggle label="Text my contacts the car photos" hint="They get a link to the photos and your pickup point." value={notify} onChange={setNotify} />
        </Card>

        <Banner tone="info">
          For your safety these photos are locked once saved. They cannot be deleted until you start your next ride.
        </Banner>
        <Button title="Save & start ride" variant="success" onPress={save} loading={saving} />
        <P muted style={{ textAlign: 'center' }}>Photos are also uploaded to SafeNg so they survive if your phone is taken.</P>
      </Screen>
    </SafeAreaView>
  );
}
