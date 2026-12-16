import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Banner, Button, Card, Field, H2, P, Screen } from '@/components/ui';
import { useSosRecorder } from '@/hooks/useSosRecorder';
import { resolveSos } from '@/lib/api';
import { buildSosText, openSmsComposer, raiseSos } from '@/lib/sos';
import type { Incident } from '@/lib/types';
import { containsCodeWord, formatDuration, uid } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

// Survives React's dev double-mount so we never send two SOS alerts for one press.
let startingFor: string | null = null;

export default function SosScreen() {
  const app = useApp();
  const { trigger } = useLocalSearchParams<{ trigger?: string }>();
  const { incident } = app;
  const [phase, setPhase] = useState<'alerting' | 'done'>(incident?.serverId || incident?.offline ? 'done' : 'alerting');
  const [hidden, setHidden] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string>();
  const [resolving, setResolving] = useState(false);
  const taps = useRef<number[]>([]);

  const active = !!incident && !incident.resolvedAt;
  const rec = useSosRecorder(active, incident?.serverId, `incidents/${incident?.id ?? 'pending'}`);

  // Start a new incident if there isn't an unresolved one already.
  useEffect(() => {
    if (incident && !incident.resolvedAt) return;
    const placeholder: Incident = {
      id: uid(),
      startedAt: Date.now(),
      trigger: trigger === 'voice' ? 'voice' : 'button',
      stations: [],
      contactsAlerted: 0,
      chunksSent: 0,
    };
    if (startingFor) return;
    startingFor = placeholder.id;
    app.setIncident(placeholder);
    setPhase('alerting');
    raiseSos({ name: app.profile.name, contacts: app.contacts, ride: app.ride && !app.ride.endedAt ? app.ride : undefined, trigger: placeholder.trigger })
      .then((res) => app.updateIncident({ ...res, id: placeholder.id, startedAt: placeholder.startedAt }))
      .catch(() => app.updateIncident({ offline: true }))
      .finally(() => {
        startingFor = null;
        setPhase('done');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Don't let the Android back button dismiss an active SOS.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => active);
    return () => sub.remove();
  }, [active]);

  const confirmSafe = async () => {
    if (!containsCodeWord(code, app.profile.codeWord)) return setCodeError('That is not your code word.');
    setResolving(true);
    if (incident?.serverId) await resolveSos(incident.serverId).catch(() => {});
    app.updateIncident({ resolvedAt: Date.now() });
    setResolving(false);
    setCancelling(false);
  };

  // Discreet mode: a black screen. Triple-tap to bring the SOS screen back.
  if (hidden) {
    return (
      <Pressable
        style={{ flex: 1, backgroundColor: '#000' }}
        onPress={() => {
          const now = Date.now();
          taps.current = [...taps.current.filter((t) => now - t < 800), now];
          if (taps.current.length >= 3) {
            taps.current = [];
            setHidden(false);
          }
        }}
      />
    );
  }

  if (incident?.resolvedAt) {
    return (
      <Screen>
        <Banner tone="success">You are marked safe. Your contacts have been told.</Banner>
        <P muted>Recordings are kept on your phone{incident.serverId ? ' and on the SafeNg incident page' : ''}.</P>
        {incident.url ? <P>Incident page: {incident.url}</P> : null}
        <Button
          title="Back to home"
          onPress={() => {
            app.setIncident(undefined);
            router.replace('/');
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <Card style={{ backgroundColor: colors.redDark, borderColor: colors.red }}>
        <H2>{phase === 'alerting' ? 'Sending SOS…' : incident?.offline ? 'SOS ready in your SMS app' : 'Help is being alerted'}</H2>
        <P>{incident?.trigger === 'voice' ? 'Triggered by your code word.' : 'Stay calm. Keep the phone hidden if you can.'}</P>
      </Card>

      <Card style={{ gap: space(2) }}>
        <Step done={!!incident?.location} pending={phase === 'alerting'} label={
            incident?.location
              ? `Location: ${incident.location.address ?? `${incident.location.lat.toFixed(4)}, ${incident.location.lng.toFixed(4)}`}`
              : phase === 'alerting'
                ? 'Getting your location'
                : 'Location unavailable: turn on GPS'
          } />
        <Step
          done={!!incident?.stations.length}
          pending={phase === 'alerting'}
          label={
            incident?.stations.length
              ? `Nearest police: ${incident.stations.map((s) => `${s.name} (${s.distanceKm} km)`).join(', ')}`
              : phase === 'alerting'
                ? 'Finding nearest police stations'
                : 'No police stations found nearby: call 112'
          }
        />
        <Step
          done={!!incident?.serverId}
          pending={phase === 'alerting'}
          label={
            incident?.serverId
              ? `${incident.contactsAlerted} of ${app.contacts.length} contacts texted`
              : incident?.offline
                ? 'Server unreachable: press Send in your SMS app'
                : 'Texting your contacts'
          }
        />
        <Step
          done={rec.status === 'recording'}
          pending={rec.status === 'idle'}
          label={
            rec.status === 'denied'
              ? 'Microphone permission denied: not recording'
              : `Recording ${formatDuration(rec.elapsedMs)} · ${rec.chunksUploaded}/${rec.chunksRecorded} clips sent${rec.pendingUploads ? ` · ${rec.pendingUploads} waiting for network` : ''}`
          }
        />
      </Card>

      {incident?.offline ? (
        <Button
          title="Open SMS again"
          variant="danger"
          onPress={() => openSmsComposer(app.contacts.map((c) => c.phone), buildSosText(app.profile.name, incident.location, incident.stations))}
        />
      ) : null}

      <View style={{ flexDirection: 'row', gap: space(3) }}>
        <Button title="Call 112" variant="danger" onPress={() => Linking.openURL('tel:112')} style={{ flex: 1 }} />
        <Button title="Call 199" variant="secondary" onPress={() => Linking.openURL('tel:199')} style={{ flex: 1 }} />
      </View>
      {incident?.stations.find((s) => s.phone) ? (
        <Button
          title={`Call ${incident.stations.find((s) => s.phone)!.name}`}
          variant="secondary"
          onPress={() => Linking.openURL(`tel:${incident.stations.find((s) => s.phone)!.phone}`)}
        />
      ) : null}

      <Button title="Black out screen (keeps recording)" variant="ghost" onPress={() => setHidden(true)} />
      <P muted style={{ textAlign: 'center' }}>Triple-tap the black screen to come back.</P>

      {cancelling ? (
        <Card>
          <Field
            label="Enter your code word to confirm you are safe"
            value={code}
            onChangeText={(t) => {
              setCode(t);
              setCodeError(undefined);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            error={codeError}
          />
          <Button title="I'm safe, stop SOS" variant="success" onPress={confirmSafe} loading={resolving} />
        </Card>
      ) : (
        <Button title="I'm safe" variant="ghost" onPress={() => setCancelling(true)} />
      )}
    </Screen>
  );
}

function Step({ done, pending, label }: { done: boolean; pending: boolean; label: string }) {
  return (
    <View style={st.row}>
      <Text style={[st.dot, { color: done ? colors.green : pending ? colors.amber : colors.muted }]}>{done ? '✓' : pending ? '…' : '•'}</Text>
      <Text style={st.label}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: space(2), alignItems: 'flex-start' },
  dot: { width: 18, fontSize: 16, fontWeight: '800' },
  label: { flex: 1, color: colors.text, fontSize: 15, lineHeight: 21 },
});
