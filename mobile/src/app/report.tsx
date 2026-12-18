import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Modal, Platform, Pressable, Text, View } from 'react-native';
import { CameraCapture } from '@/components/CameraCapture';
import { HoldToSos } from '@/components/HoldToSos';
import { MediaImage } from '@/components/MediaImage';
import { Banner, Button, Card, Chip, Field, H2, P, Screen, Toggle } from '@/components/ui';
import { en, type Key } from '@/i18n/en';
import { useT } from '@/i18n';
import { submitReport } from '@/lib/api';
import { emergencyFor } from '@/lib/countries';
import { getFix, withAddress } from '@/lib/location';
import { persistMedia } from '@/lib/media';
import type { EmergencyType, GeoPoint, Report } from '@/lib/types';
import { formatDuration, formatTime, mapsLink, uid } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';
import { recordingOptions } from '@/lib/recording';

const RECORDING = recordingOptions();

// Category ids. The report is stored and sent with the English name, which is what the admin dashboard reads.
const CATEGORIES = ['one_chance', 'kidnapping', 'robbery', 'sexual_assault', 'domestic_violence', 'assault', 'theft', 'vehicle', 'harassment', 'other'] as const;
type Category = (typeof CATEGORIES)[number];
const catKey = (c: Category) => `report.cat.${c}` as Key;
/** The emergency type an SOS from this report starts with. Unmatched categories let the person pick on the SOS screen. */
const SOS_TYPE: Partial<Record<Category, EmergencyType>> = {
  one_chance: 'one_chance',
  kidnapping: 'kidnapping',
  robbery: 'robbery',
  sexual_assault: 'sexual_assault',
  domestic_violence: 'domestic_violence',
};
const MAX_PHOTOS = 6;

export default function ReportScreen() {
  const app = useApp();
  const t = useT();
  const [id] = useState(uid);
  const [category, setCategory] = useState<Category>('one_chance');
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

  const recorder = useAudioRecorder(RECORDING);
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
      if (!recorder.uri) return;
      const saved = await persistMedia(recorder.uri, `reports/${id}`, Platform.OS === 'web' ? 'audio.webm' : 'audio.m4a');
      setAudio(saved);
      return saved;
    }
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) return alert(t('report.micNeeded'));
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
  };

  const draft = (audioUri = audio): Report => ({
    id,
    category: en[catKey(category)],
    description: description.trim(),
    occurredAt: startedAt,
    createdAt: Date.now(),
    location,
    photos,
    audio: audioUri,
    anonymous,
    status: 'pending',
  });

  // In danger while reporting: alert contacts at once. What was filled in so far is kept on the phone
  // (with any recording stopped and saved) so it can be finished and sent later from "Your reports".
  const sosStarted = useRef(false);
  const startSos = async () => {
    if (sosStarted.current) return;
    sosStarted.current = true;
    router.push({ pathname: '/sos', params: { trigger: 'button', type: SOS_TYPE[category] ?? '' } });
    const recorded = recState.isRecording ? await toggleRecording().catch(() => undefined) : undefined;
    const audioUri = recorded ?? audio;
    if (description.trim() || photos.length || audioUri) app.saveReport(draft(audioUri));
  };

  const send = async () => {
    if (recState.isRecording) await toggleRecording();
    setSending(true);
    const report: Report = {
      id,
      category: en[catKey(category)],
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
        <Banner tone={result === 'sent' ? 'success' : 'warn'}>{result === 'sent' ? t('report.sent') : t('report.pending')}</Banner>
        <DangerPanel onSos={startSos} />
        <History />
      </Screen>
    );
  }

  return (
    <Screen>
      <DangerPanel onSos={startSos} />

      <Card>
        <H2>{t('report.what')}</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2), marginTop: space(2) }}>
          {CATEGORIES.map((c) => (
            <Chip key={c} label={t(catKey(c))} selected={category === c} onPress={() => setCategory(c)} />
          ))}
        </View>
      </Card>

      <Card>
        <P muted>
          📍 {locating ? t('report.gettingLocation') : location ? location.address ?? mapsLink(location) : t('report.noLocation')}
          {'\n'}🕒 {formatTime(startedAt)}
        </P>
      </Card>

      <Field
        label={t('report.details')}
        value={description}
        onChangeText={setDescription}
        multiline
        placeholder={t('report.detailsPlaceholder')}
      />

      <Card>
        <H2>{t('report.evidence')}</H2>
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
              <Text style={{ color: colors.muted, fontSize: 12 }}>{t('report.photo')}</Text>
            </Pressable>
          ) : null}
        </View>
        <Button
          title={recState.isRecording ? t('report.stopRecording', { time: formatDuration(recState.durationMillis) }) : audio ? t('report.reRecord') : t('report.record')}
          variant={recState.isRecording ? 'danger' : 'secondary'}
          onPress={toggleRecording}
        />
        {audio && !recState.isRecording ? <P muted style={{ marginTop: space(2) }}>{t('report.audioAttached')}</P> : null}
      </Card>

      <Toggle label={t('report.anonymous')} hint={t('report.anonymousHint')} value={anonymous} onChange={setAnonymous} />
      <Button title={t('report.send')} variant="danger" onPress={send} loading={sending} />
      <History />

      <Modal visible={camera} animationType="slide" onRequestClose={() => setCamera(false)}>
        <CameraCapture
          title={t('report.cameraTitle')}
          instructions={t('report.cameraHelp')}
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

/** Top of the report screen: someone reporting may still be in danger, so SOS is one hold away. */
function DangerPanel({ onSos }: { onSos: () => void }) {
  const app = useApp();
  const t = useT();
  const emergency = emergencyFor(app.profile.country);
  if (app.incident && !app.incident.resolvedAt) {
    return (
      <Card onPress={() => router.push('/sos')} style={{ backgroundColor: colors.redDark, borderColor: colors.red }}>
        <H2>{t('home.sosActiveTitle')}</H2>
        <P>{t('home.sosActiveBody')}</P>
      </Card>
    );
  }
  return (
    <Card style={{ borderColor: colors.red, flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
      <View style={{ flex: 1, gap: space(1) }}>
        <H2>{t('report.dangerTitle')}</H2>
        <P muted>{t('report.dangerBody')}</P>
        <Pressable accessibilityRole="button" onPress={() => Linking.openURL(`tel:${emergency.general}`)}>
          <Text style={{ color: colors.red, fontWeight: '700', marginTop: space(1) }}>{t('home.callEmergency', { number: emergency.general })}</Text>
        </Pressable>
      </View>
      <HoldToSos size={120} onTrigger={onSos} />
    </Card>
  );
}

function History() {
  const app = useApp();
  const t = useT();
  const [busy, setBusy] = useState<string>();
  if (!app.reports.length) return null;
  return (
    <Card style={{ gap: space(2) }}>
      <H2>{t('report.history')}</H2>
      {app.reports.slice(0, 10).map((r) => (
        <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <P>
            {r.category} · {formatTime(r.createdAt)}
          </P>
          {r.status === 'sent' ? (
            <Text style={{ color: colors.mint }}>{t('report.statusSent')}</Text>
          ) : (
            <Pressable
              disabled={busy === r.id}
              onPress={async () => {
                setBusy(r.id);
                try {
                  const res = await submitReport(r, app.profile.name);
                  app.saveReport({ ...r, status: 'sent', serverId: res.id });
                } catch {
                  alert(t('report.stillOffline'));
                }
                setBusy(undefined);
              }}
            >
              <Text style={{ color: colors.amber, fontWeight: '700' }}>{busy === r.id ? t('report.sending') : t('report.resend')}</Text>
            </Pressable>
          )}
        </View>
      ))}
    </Card>
  );
}
