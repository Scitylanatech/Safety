import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Banner, Button, Card, Chip, Field, H2, P, Screen, Toggle } from '@/components/ui';
import { checkInWatch, endWatchOnServer, startWatchOnServer } from '@/lib/api';
import { CHECKIN_OPTIONS, WATCH_SITUATIONS, checkinLabel, situationLabel } from '@/lib/emergency';
import { getFix } from '@/lib/location';
import type { Watch, WatchSituation } from '@/lib/types';
import { containsCodeWord, formatTime, uid } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

const GRACE_MIN = 5; // the server texts contacts this long after a missed check-in
const deadlineFrom = (minutes: number) => (minutes > 0 ? Date.now() + minutes * 60_000 : undefined);

/** "in 1 h 05 min", "in 4 min", "3 min ago" */
function relative(t: number, now: number) {
  const mins = Math.round((t - now) / 60_000);
  const abs = Math.abs(mins);
  const text = abs >= 60 ? `${Math.floor(abs / 60)} h ${String(abs % 60).padStart(2, '0')} min` : `${abs} min`;
  return mins >= 0 ? `in ${text}` : `${text} ago`;
}

export default function WatchScreen() {
  const app = useApp();
  const { watch } = app;
  const active = watch && !watch.endedAt;
  return active ? <ActiveWatch watch={watch} /> : <StartWatch />;
}

function StartWatch() {
  const app = useApp();
  const [situation, setSituation] = useState<WatchSituation>('walking');
  const [note, setNote] = useState('');
  const [minutes, setMinutes] = useState(60);
  const [listening, setListening] = useState(true);
  const [notify, setNotify] = useState(false);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    const w: Watch = {
      id: uid(),
      createdAt: Date.now(),
      situation,
      note: note.trim() || undefined,
      listening,
      intervalMin: minutes,
      deadline: deadlineFrom(minutes),
    };
    // Start locally first so code word listening begins at once, whatever the network does.
    app.setWatch(w);
    const location = await getFix({ fast: true, timeoutMs: 5000 }).catch(() => undefined);
    try {
      const res = await startWatchOnServer(w, { name: app.profile.name, gender: app.profile.gender, contacts: app.contacts, notify, location });
      app.updateWatch({ serverId: res.id, syncError: undefined }, w.id);
    } catch {
      app.updateWatch({ syncError: 'Could not reach SafeNg' }, w.id);
    }
    setBusy(false);
  };

  return (
    <Screen>
      <P muted>
        For anytime situations that aren't a ride: walking home, meeting someone new, a tense night at home. While a watch is
        on, saying your code word raises an SOS. With a check-in timer, your contacts are texted if you don't check in.
      </P>

      <Card style={{ gap: space(2) }}>
        <H2>What are you doing?</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {WATCH_SITUATIONS.map((s) => (
            <Chip key={s.key} label={s.label} selected={situation === s.key} onPress={() => setSituation(s.key)} />
          ))}
        </View>
        <Field
          label="Details (optional)"
          value={note}
          onChangeText={setNote}
          placeholder="e.g. Meeting Tunde at Ikeja City Mall"
          maxLength={200}
          hint="Shared with your contacts only if they are alerted, or if you text them below."
        />
      </Card>

      <Card style={{ gap: space(2) }}>
        <H2>Check-in timer</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {CHECKIN_OPTIONS.map((m) => (
            <Chip key={m} label={checkinLabel(m)} selected={minutes === m} onPress={() => setMinutes(m)} />
          ))}
        </View>
        <P muted>
          {minutes
            ? `If you don't check in within ${checkinLabel(minutes)}, your contacts are texted ${GRACE_MIN} minutes later with your last known location. Checking in needs internet.`
            : 'No automatic alert. You can still raise an SOS or say your code word.'}
        </P>
      </Card>

      <Card>
        <Toggle label="Listen for my code word" hint="Keep SafeNg open. Saying the word raises an SOS." value={listening} onChange={setListening} />
        <Toggle label="Text my contacts that I've started a watch" hint="Uses one SMS per contact." value={notify} onChange={setNotify} />
      </Card>

      <Button title="Start safety watch" onPress={start} loading={busy} />
    </Screen>
  );
}

function ActiveWatch({ watch }: { watch: Watch }) {
  const app = useApp();
  const [now, setNow] = useState(Date.now());
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string>();
  const [minutes, setMinutes] = useState(watch.intervalMin);
  const [busy, setBusy] = useState<'checkin' | 'end' | 'retry'>();
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string }>();

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const overdue = !!watch.deadline && now > watch.deadline;
  const alertAt = watch.deadline ? watch.deadline + GRACE_MIN * 60_000 : undefined;

  // Checking in and ending both need the code word, so someone else can't silence the alert.
  const codeOk = () => {
    if (containsCodeWord(code, app.profile.codeWord)) return true;
    setCodeError('That is not your code word.');
    return false;
  };

  const checkIn = async () => {
    if (!codeOk()) return;
    setBusy('checkin');
    setMsg(undefined);
    const deadline = deadlineFrom(minutes);
    try {
      if (watch.serverId) {
        const location = await getFix({ fast: true, timeoutMs: 5000 }).catch(() => undefined);
        await checkInWatch(watch.serverId, deadline, location);
      }
      app.updateWatch({ deadline, intervalMin: minutes, lastCheckInAt: Date.now() }, watch.id);
      setCode('');
      setMsg({ tone: 'success', text: deadline ? `Checked in. Next check-in by ${formatTime(deadline)}.` : 'Checked in. Timer off.' });
    } catch {
      setMsg({
        tone: 'danger',
        text: `Couldn't reach SafeNg, so you are not checked in${alertAt ? ` and contacts may be texted at ${formatTime(alertAt)}` : ''}. Check your connection and try again.`,
      });
    }
    setBusy(undefined);
  };

  const end = async () => {
    if (!codeOk()) return;
    setBusy('end');
    if (watch.serverId) {
      try {
        await endWatchOnServer(watch.serverId);
      } catch {
        setBusy(undefined);
        return setMsg({ tone: 'danger', text: "Couldn't reach SafeNg to stop the timer. Check your connection and try again." });
      }
    }
    app.updateWatch({ endedAt: Date.now(), endedBy: 'user' }, watch.id);
    setBusy(undefined);
    router.replace('/');
  };

  const retry = async () => {
    setBusy('retry');
    const location = await getFix({ fast: true, timeoutMs: 5000 }).catch(() => undefined);
    try {
      // The timer restarts from now with the same interval.
      const fresh = { ...watch, deadline: deadlineFrom(watch.intervalMin) };
      const res = await startWatchOnServer(fresh, { name: app.profile.name, gender: app.profile.gender, contacts: app.contacts, notify: false, location });
      app.updateWatch({ serverId: res.id, deadline: fresh.deadline, syncError: undefined }, watch.id);
    } catch {
      app.updateWatch({ syncError: 'Could not reach SafeNg' }, watch.id);
    }
    setBusy(undefined);
  };

  return (
    <Screen>
      {watch.syncError ? (
        <Banner tone="warn">
          SafeNg couldn't be reached, so your contacts will NOT be alerted if you miss a check-in. Code word listening still
          works.
        </Banner>
      ) : null}
      {watch.syncError ? <Button title="Try again" variant="secondary" onPress={retry} loading={busy === 'retry'} /> : null}

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>{situationLabel(watch.situation)}</H2>
          <Text style={{ color: colors.mint, fontWeight: '700' }}>● On watch</Text>
        </View>
        {watch.note ? <P>{watch.note}</P> : null}
        <P muted>
          Started {formatTime(watch.createdAt)}
          {watch.listening ? ' · listening for your code word' : ''}
        </P>
      </Card>

      {watch.deadline ? (
        <Banner tone={overdue ? 'danger' : 'info'}>
          {overdue
            ? `Check in now. Your contacts will be texted at ${formatTime(alertAt!)} (${relative(alertAt!, now)}).`
            : `Check in by ${formatTime(watch.deadline)} (${relative(watch.deadline, now)}).`}
        </Banner>
      ) : (
        <Banner tone="info">No check-in timer. Say your code word or hold SOS if you need help.</Banner>
      )}

      <Button title="Raise SOS now" variant="danger" onPress={() => router.push({ pathname: '/sos', params: { trigger: 'button' } })} />

      <Card style={{ gap: space(2) }}>
        <H2>I'm OK</H2>
        <P muted>Next check-in:</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {CHECKIN_OPTIONS.map((m) => (
            <Chip key={m} label={checkinLabel(m)} selected={minutes === m} onPress={() => setMinutes(m)} />
          ))}
        </View>
        <Field
          label="Your code word"
          value={code}
          onChangeText={(t) => {
            setCode(t);
            setCodeError(undefined);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          error={codeError}
          hint="Needed to check in or end the watch, so nobody else can stop the alert."
        />
        <Button title="Check in" onPress={checkIn} loading={busy === 'checkin'} disabled={!code} />
        <Button title="End watch" variant="ghost" onPress={end} loading={busy === 'end'} disabled={!code} />
        {msg ? <Banner tone={msg.tone}>{msg.text}</Banner> : null}
      </Card>
    </Screen>
  );
}
