import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraCapture } from '@/components/CameraCapture';
import { CollapsedPhotos } from '@/components/CollapsedPhotos';
import { StampedPhoto } from '@/components/MediaImage';
import { Banner, Button, Card, Field, H1, P, Screen, Toggle } from '@/components/ui';
import { useT, type T } from '@/i18n';
import type { Key } from '@/i18n/en';
import { readPlateFromPhoto } from '@/lib/api';
import { getFix, withAddress } from '@/lib/location';
import { persistMedia } from '@/lib/media';
import { prefetchStations } from '@/lib/police';
import { syncRide } from '@/lib/rideUpload';
import type { GeoPoint, Ride, RidePhoto, RidePhotoKind } from '@/lib/types';
import { uid } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

// Texts are in the translations: ride.step.<kind>.label / .title / .help
const STEPS: { kind: RidePhotoKind; required: boolean }[] = [
  { kind: 'exterior', required: true },
  { kind: 'plate', required: true },
  { kind: 'driver', required: false },
  { kind: 'interior', required: false },
];
const stepText = (t: T, kind: RidePhotoKind, part: 'label' | 'title' | 'help') => t(`ride.step.${kind}.${part}` as Key);

type Shot = Omit<RidePhoto, 'uri'> & { tempUri: string };

export default function NewRide() {
  const app = useApp();
  const t = useT();
  const [step, setStep] = useState(0);
  const [shots, setShots] = useState<Shot[]>([]);
  const [plate, setPlate] = useState('');
  // Plate reading from the photos: the close-up wins over the whole-car shot, and typing always wins.
  const [plateStatus, setPlateStatus] = useState<'idle' | 'reading' | 'read' | 'failed'>('idle');
  const plateEdited = useRef(false);
  const plateFrom = useRef<RidePhotoKind | undefined>(undefined);
  const readPlate = (uri: string, kind: RidePhotoKind) => {
    if (plateEdited.current) return;
    setPlateStatus((s) => (s === 'read' ? s : 'reading'));
    readPlateFromPhoto(uri)
      .then((found) => {
        if (plateEdited.current) return;
        if (found && (kind === 'plate' || plateFrom.current !== 'plate')) {
          plateFrom.current = kind;
          setPlate(found.plate);
          setPlateStatus('read');
        } else if (!found) setPlateStatus((s) => (s === 'read' ? s : 'failed'));
      })
      .catch(() => setPlateStatus((s) => (s === 'read' ? s : 'failed')));
  };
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
        title={stepText(t, current.kind, 'title')}
        instructions={
          canSkip || current.required
            ? stepText(t, current.kind, 'help')
            : `${stepText(t, current.kind, 'help')} ${t('ride.requiredBecauseSkipped')}`
        }
        note={current.kind === 'exterior' || current.kind === 'plate' ? t('ride.plateClearNote') : undefined}
        reviewNote={current.kind === 'exterior' || current.kind === 'plate' ? t('ride.plateReviewNote') : undefined}
        onCancel={() => router.back()}
        onSkip={canSkip ? () => setStep(step + 1) : undefined}
        onCapture={(tempUri) => {
          const shot = { kind: current.kind, label: stepText(t, current.kind, 'label'), tempUri, takenAt: Date.now(), location: lastFix.current };
          setShots((s) => [...s.filter((x) => x.kind !== current.kind), shot]);
          setStep(step + 1);
          if (current.kind === 'plate' || current.kind === 'exterior') readPlate(tempUri, current.kind);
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
      alert(t('ride.saveFailed', { error: e instanceof Error ? e.message : String(e) }));
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Screen>
        <H1>{t('ride.details')}</H1>
        <CollapsedPhotos count={shots.length}>
          {shots.map((s) => (
            <StampedPhoto key={s.kind} uri={s.tempUri} label={s.label} takenAt={s.takenAt} location={s.location} />
          ))}
        </CollapsedPhotos>
        <Button title={t('ride.retake')} variant="ghost" onPress={() => setStep(0)} />

        <Card>
          <Field
            label={t('ride.plateField')}
            value={plate}
            onChangeText={(v) => {
              plateEdited.current = true;
              setPlate(v);
              setPlateStatus('idle');
            }}
            placeholder={plateStatus === 'reading' ? t('ride.plateReading') : t('ride.platePlaceholder')}
            autoCapitalize="characters"
            hint={plateStatus === 'reading' ? t('ride.plateReading') : plateStatus === 'read' ? t('ride.plateRead') : plateStatus === 'failed' ? t('ride.plateFailed') : undefined}
          />
          <Field label={t('ride.notes')} value={notes} onChangeText={setNotes} placeholder={t('ride.notesPlaceholder')} multiline />
          <Toggle
            label={t('ride.listen', { word: app.profile.codeWord })}
            hint={t('ride.listenHint')}
            value={listening}
            onChange={setListening}
          />
          <Toggle label={t('ride.notify')} hint={t('ride.notifyHint')} value={notify} onChange={setNotify} />
        </Card>

        <Banner tone="info">{t('ride.lockedInfo')}</Banner>
        <Button title={t('ride.saveStart')} variant="success" onPress={save} loading={saving} />
        <P muted style={{ textAlign: 'center' }}>{t('ride.uploadNote')}</P>
      </Screen>
    </SafeAreaView>
  );
}
