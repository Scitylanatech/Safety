import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Banner, Button, Card, Chip, Field, H2, P, Screen } from '@/components/ui';
import { useSosRecorder } from '@/hooks/useSosRecorder';
import { QuizCover } from '@/components/QuizCover';
import { resolveSos, setSosType } from '@/lib/api';
import { useLang, useT } from '@/i18n';
import { emergencyFor } from '@/lib/countries';
import { EMERGENCY_TYPES, emergencyHint, emergencyLabel } from '@/lib/emergency';
import { buildSosText, openSmsComposer, raiseSos } from '@/lib/sos';
import type { EmergencyType, Incident } from '@/lib/types';
import { containsCodeWord, formatDuration, uid } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

// Survives React's dev double-mount so we never send two SOS alerts for one press.
let startingFor: string | null = null;

export default function SosScreen() {
  const app = useApp();
  const t = useT();
  const lang = useLang();
  const emergency = emergencyFor(app.profile.country);
  const { trigger, type: typeParam } = useLocalSearchParams<{ trigger?: string; type?: string }>();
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

  // As soon as recording starts, cover the screen with a plain quiz so an attacker doesn't see an SOS.
  // Shown once per incident; "Done" brings the SOS screen back, and the button below covers it again.
  const [quiz, setQuiz] = useState(false);
  const coveredFor = useRef<string | null>(null);
  useEffect(() => {
    if (rec.status !== 'recording' || !incident || incident.resolvedAt || coveredFor.current === incident.id) return;
    coveredFor.current = incident.id;
    setQuiz(true);
  }, [rec.status, incident?.id, incident?.resolvedAt]);

  // Start a new incident if there isn't an unresolved one already.
  useEffect(() => {
    if (incident && !incident.resolvedAt) return;
    const ride = app.ride && !app.ride.endedAt ? app.ride : undefined;
    const watch = !ride && app.watch && !app.watch.endedAt ? app.watch : undefined;
    const placeholder: Incident = {
      id: uid(),
      startedAt: Date.now(),
      trigger: trigger === 'voice' ? 'voice' : 'button',
      context: ride ? 'ride' : watch ? 'watch' : 'anytime',
      // A ride SOS is a one-chance alert unless the person says otherwise; the server assumes the same.
      // From the crime report, the report's category is the starting type (still changeable, synced below).
      type: ride ? 'one_chance' : EMERGENCY_TYPES.includes(typeParam as EmergencyType) ? (typeParam as EmergencyType) : undefined,
      typeSynced: ride ? 'one_chance' : undefined,
      stations: [],
      contactsAlerted: 0,
      chunksSent: 0,
    };
    if (startingFor) return;
    startingFor = placeholder.id;
    app.setIncident(placeholder);
    setPhase('alerting');
    raiseSos({
      name: app.profile.name,
      gender: app.profile.gender,
      contacts: app.contacts,
      ride,
      watch,
      t,
      lang,
      country: app.profile.country,
      emergency,
      trigger: placeholder.trigger,
    })
      .then((res) => {
        // Keep any type the person picked while the alert was sending.
        const { type: _t, typeSynced: _s, context: _c, ...rest } = res;
        app.updateIncident({ ...rest, id: placeholder.id, startedAt: placeholder.startedAt });
        // The server ended the watch's check-in timer when it got the SOS.
        if (watch && res.serverId && watch.serverId) app.updateWatch({ endedAt: Date.now(), endedBy: 'sos' }, watch.id);
      })
      .catch(() => app.updateIncident({ offline: true }))
      .finally(() => {
        startingFor = null;
        setPhase('done');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tell the server what's happening once we have an incident id (and again if it changes).
  useEffect(() => {
    if (!incident?.serverId || !incident.type || incident.type === incident.typeSynced) return;
    const type = incident.type;
    setSosType(incident.serverId, type)
      .then(() => app.updateIncident({ typeSynced: type }))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incident?.serverId, incident?.type, incident?.typeSynced]);

  const pickType = (type: EmergencyType) => app.updateIncident({ type });


  // Don't let the Android back button dismiss an active SOS.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => active);
    return () => sub.remove();
  }, [active]);

  const confirmSafe = async () => {
    if (!containsCodeWord(code, app.profile.codeWord)) return setCodeError(t('sos.wrongCode'));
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
          taps.current = [...taps.current.filter((x) => now - x < 800), now];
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
        <Banner tone="success">{t('sos.markedSafe')}</Banner>
        <P muted>{incident.serverId ? t('sos.keptOnPhoneAndPage') : t('sos.keptOnPhone')}</P>
        {incident.url ? <P>{t('sos.incidentPage', { url: incident.url })}</P> : null}
        <Button
          title={t('sos.backHome')}
          onPress={() => {
            app.setIncident(undefined);
            router.replace('/');
          }}
        />
      </Screen>
    );
  }

  const station = incident?.stations.find((x) => x.phone);
  const place = incident?.location
    ? (incident.location.address ?? `${incident.location.lat.toFixed(4)}, ${incident.location.lng.toFixed(4)}`)
    : '';

  return (
    <Screen>
      <Card style={{ backgroundColor: colors.redDark, borderColor: colors.red }}>
        <H2>{phase === 'alerting' ? t('sos.sending') : incident?.offline ? t('sos.readyInSms') : t('sos.alerting')}</H2>
        <P>{incident?.trigger === 'voice' ? t('sos.byVoice') : t('sos.stayCalm')}</P>
      </Card>

      <Card style={{ gap: space(2) }}>
        <Step
          done={!!incident?.location}
          pending={phase === 'alerting'}
          label={incident?.location ? t('sos.location', { place }) : phase === 'alerting' ? t('sos.gettingLocation') : t('sos.noLocation')}
        />
        <Step
          done={!!incident?.stations.length}
          pending={phase === 'alerting'}
          label={
            incident?.stations.length
              ? t('sos.police', { list: incident.stations.map((x) => `${x.name} (${x.distanceKm} km)`).join(', ') })
              : phase === 'alerting'
                ? t('sos.findingPolice')
                : t('sos.noPolice', { number: emergency.general })
          }
        />
        <Step
          done={!!incident?.serverId}
          pending={phase === 'alerting'}
          label={
            incident?.serverId
              ? t('sos.texted', { sent: incident.contactsAlerted, total: app.contacts.length })
              : incident?.offline
                ? t('sos.serverDown')
                : t('sos.texting')
          }
        />
        {incident?.nearbyAlerted ? <Step done pending={false} label={t('sos.nearby', { count: incident.nearbyAlerted })} /> : null}
        <Step
          done={rec.status === 'recording'}
          pending={rec.status === 'idle'}
          label={
            rec.status === 'denied'
              ? t('sos.micDenied')
              : t(rec.mode === 'video' ? 'sos.recordingVideo' : 'sos.recording', { time: formatDuration(rec.elapsedMs), sent: rec.chunksUploaded, total: rec.chunksRecorded }) +
                (rec.pendingUploads ? t('sos.waitingNetwork', { count: rec.pendingUploads }) : '')
          }
        />
      </Card>

      <Card style={{ gap: space(2) }}>
        <H2>{t('sos.whatTitle')}</H2>
        <P muted>{t('sos.whatHelp')}</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {EMERGENCY_TYPES.map((key) => (
            <Chip key={key} label={emergencyLabel(t, key)} selected={incident?.type === key} onPress={() => pickType(key)} />
          ))}
        </View>
        {incident?.type ? <P>{emergencyHint(t, incident.type, emergency.general)}</P> : null}
        {incident?.type && incident.serverId && incident.type !== incident.typeSynced ? <P muted>{t('sos.typeSending')}</P> : null}
        {incident?.type && incident.offline ? <P muted>{t('sos.typeOffline')}</P> : null}
      </Card>

      {incident?.offline || (incident?.serverId && incident.contactsAlerted < app.contacts.length) ? (
        // Offline, or the server couldn't reach everyone (e.g. no SMS service and no email for some contacts).
        <Button
          title={incident.offline ? t('sos.openSmsAgain') : t('sos.textFromPhone')}
          variant="danger"
          onPress={() =>
            openSmsComposer(
              app.contacts.map((c) => c.phone),
              buildSosText(t, app.profile.name, incident.location, incident.stations, emergency, incident.context === 'watch' ? app.watch : undefined) +
                (incident.url ? `\n${incident.url}` : ''),
            )
          }
        />
      ) : null}

      <View style={{ flexDirection: 'row', gap: space(3) }}>
        <Button title={t('common.call', { number: emergency.general })} variant="danger" onPress={() => Linking.openURL(`tel:${emergency.general}`)} style={{ flex: 1 }} />
        {emergency.police && emergency.police !== emergency.general ? (
          <Button title={t('common.call', { number: emergency.police })} variant="secondary" onPress={() => Linking.openURL(`tel:${emergency.police}`)} style={{ flex: 1 }} />
        ) : null}
      </View>
      {station ? (
        <Button title={t('sos.callStation', { name: station.name })} variant="secondary" onPress={() => Linking.openURL(`tel:${station.phone}`)} />
      ) : null}

      <Button title={t('sos.quizCover')} variant="ghost" onPress={() => setQuiz(true)} />
      <Button title={t('sos.blackout')} variant="ghost" onPress={() => setHidden(true)} />
      <P muted style={{ textAlign: 'center' }}>{t('sos.blackoutHelp')}</P>

      {cancelling ? (
        <Card>
          <Field
            label={t('sos.enterCode')}
            value={code}
            onChangeText={(v) => {
              setCode(v);
              setCodeError(undefined);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            error={codeError}
          />
          <Button title={t('sos.stop')} variant="success" onPress={confirmSafe} loading={resolving} />
        </Card>
      ) : (
        <Button title={t('sos.imSafe')} variant="ghost" onPress={() => setCancelling(true)} />
      )}
      <QuizCover visible={quiz} onClose={() => setQuiz(false)} />
    </Screen>
  );
}

function Step({ done, pending, label }: { done: boolean; pending: boolean; label: string }) {
  return (
    <View style={st.row}>
      <Text style={[st.dot, { color: done ? colors.mint : pending ? colors.amber : colors.muted }]}>{done ? '✓' : pending ? '…' : '•'}</Text>
      <Text style={st.label}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: space(2), alignItems: 'flex-start' },
  dot: { width: 18, fontSize: 16, fontWeight: '800' },
  label: { flex: 1, color: colors.text, fontSize: 15, lineHeight: 21 },
});
