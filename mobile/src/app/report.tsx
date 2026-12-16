import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';
import { CameraCapture } from '@/components/CameraCapture';
import { MediaImage } from '@/components/MediaImage';
import { Banner, Button, Card, Chip, Field, H2, P, Screen, Toggle } from '@/components/ui';
import { submitReport } from '@/lib/api';
import { getFix, withAddress } from '@/lib/location';
import { persistMedia } from '@/lib/media';
import type { GeoPoint, Report } from '@/lib/types';
import { formatDuration, formatTime, mapsLink, uid } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

const CATEGORIES = ['One-chance', 'Robbery', 'Kidnapping', 'Assault', 'Theft', 'Suspicious vehicle', 'Harassment', 'Other'];
const MAX_PHOTOS = 6;

export default function ReportScreen() {
  const app = useApp();
  const [id] = useState(uid);
  const [category, setCategory] = useState('One-chance');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [audio, setAudio] = useState<string>();
  const [anonymous, setAnonymous] = useState(false);
  const [location, setLocation] = useState<GeoPoint>();
  const [locating, setLocating] = useState(true);
  const [camera, setCamera] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<'sent' | 'pending'>();
  const [startedAt] = useState(Date.now());

  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 });
  const recState = useAudioRecorderState(recorder);

  // Stamp the report with where you are right now.
  useEffect(() => {
    getFix({ fast: true })
      .then(async (p) => p && setLocation(await withAddress(p)))
      .finally(() => setLocating(false));
  }, []);

  const toggleRecording = async () => {
    if (recState.isRecording) {
      await recorder.stop();
      if (recorder.uri) setAudio(await persistMedia(recorder.uri, `reports/${id}`, Platform.OS === 'web' ? 'audio.webm' : 'audio.m4a'));
      return;
    }
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) return alert('Microphone permission is needed to record audio.');
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
  };

  const send = async () => {
    if (recState.isRecording) await toggleRecording();
    setSending(true);
    const report: Report = {
      id,
      category,
      description: description.trim(),
      occurredAt: startedAt,
      createdAt: Date.now(),
      location,
      photos,
      audio,
      anonymous,
      status: 'pending',
    };
    try {
      const res = await submitReport(report, app.profile.name);
      app.saveReport({ ...report, status: 'sent', serverId: res.id });
      setResult('sent');
    } catch {
      app.saveReport(report); // kept on the phone; can be resent from history
      setResult('pending');
    } finally {
      setSending(false);
    }
  };

  if (result) {
    return (
      <Screen>
        <Banner tone={result === 'sent' ? 'success' : 'warn'}>
          {result === 'sent'
            ? 'Report sent. Thank you for helping keep others safe.'
            : 'No connection. The report is saved on your phone. Resend it from the history below.'}
        </Banner>
        <Banner tone="danger">If you are still in danger, call 112 or use the SOS button.</Banner>
        <History />
      </Screen>
    );
  }

  return (
    <Screen>
      <Card>
        <H2>What happened?</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2), marginTop: space(2) }}>
          {CATEGORIES.map((c) => (
            <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
          ))}
        </View>
      </Card>

      <Card>
        <P muted>
          📍 {locating ? 'Getting location…' : location ? location.address ?? mapsLink(location) : 'Location unavailable'}
          {'\n'}🕒 {formatTime(startedAt)}
        </P>
      </Card>

      <Field
        label="Details (optional)"
        value={description}
        onChangeText={setDescription}
        multiline
        placeholder="Vehicle, plate, number of people, which way they went…"
      />

      <Card>
        <H2>Evidence</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2), marginVertical: space(3) }}>
          {photos.map((p) => (
            <MediaImage key={p} uri={p} style={{ width: 84, height: 84, borderRadius: 8 }} />
          ))}
          {photos.length < MAX_PHOTOS ? (
            <Pressable
              onPress={() => setCamera(true)}
              style={{ width: 84, height: 84, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ color: colors.text, fontSize: 28 }}>+</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>Photo</Text>
            </Pressable>
          ) : null}
        </View>
        <Button
          title={recState.isRecording ? `Stop recording ${formatDuration(recState.durationMillis)}` : audio ? 'Re-record audio' : 'Record audio'}
          variant={recState.isRecording ? 'danger' : 'secondary'}
          onPress={toggleRecording}
        />
        {audio && !recState.isRecording ? <P muted style={{ marginTop: space(2) }}>✓ Audio attached</P> : null}
      </Card>

      <Toggle label="Report anonymously" hint="Your name will not be attached." value={anonymous} onChange={setAnonymous} />
      <Button title="Send report" variant="danger" onPress={send} loading={sending} />
      <History />

      <Modal visible={camera} animationType="slide" onRequestClose={() => setCamera(false)}>
        <CameraCapture
          title="Evidence photo"
          instructions="Vehicles, plates, faces, injuries or the scene."
          onCancel={() => setCamera(false)}
          onCapture={async (temp) => {
            setCamera(false);
            const uri = await persistMedia(temp, `reports/${id}`, `photo-${Date.now()}.jpg`);
            setPhotos((p) => [...p, uri]);
          }}
        />
      </Modal>
    </Screen>
  );
}

function History() {
  const app = useApp();
  const [busy, setBusy] = useState<string>();
  if (!app.reports.length) return null;
  return (
    <Card style={{ gap: space(2) }}>
      <H2>Your reports</H2>
      {app.reports.slice(0, 10).map((r) => (
        <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <P>
            {r.category} · {formatTime(r.createdAt)}
          </P>
          {r.status === 'sent' ? (
            <Text style={{ color: colors.green }}>Sent</Text>
          ) : (
            <Pressable
              disabled={busy === r.id}
              onPress={async () => {
                setBusy(r.id);
                try {
                  const res = await submitReport(r, app.profile.name);
                  app.saveReport({ ...r, status: 'sent', serverId: res.id });
                } catch {
                  alert('Still no connection. Try again later.');
                }
                setBusy(undefined);
              }}
            >
              <Text style={{ color: colors.amber, fontWeight: '700' }}>{busy === r.id ? 'Sending…' : 'Resend'}</Text>
            </Pressable>
          )}
        </View>
      ))}
    </Card>
  );
}
