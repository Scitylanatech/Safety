import { VoiceStatus } from '@/components/VoiceStatus';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Banner, Button, Card, Chip, Field, H2, P, Screen, Toggle } from '@/components/ui';
import { checkInWatch, endWatchOnServer, startWatchOnServer, uploadWatchPhotos } from '@/lib/api';
import { persistMedia } from '@/lib/media';
import { HideScreenButton } from '@/components/QuizCover';
import { QuizCard } from '@/components/QuizPlayer';
import { WatchPhotos, type NewWatchPhoto } from '@/components/WatchPhotos';
import { useLang, useT, type T } from '@/i18n';
import { emergencyFor } from '@/lib/countries';
import { WATCH_SITUATIONS, checkinLabel, situationLabel } from '@/lib/emergency';
import { CheckinChips } from '@/components/CheckinChips';
import { getFix } from '@/lib/location';
import type { Watch, WatchPhoto, WatchSituation } from '@/lib/types';
import { containsCodeWord, formatTime, uid } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

const GRACE_MIN = 5; // the server texts contacts this long after a missed check-in
const deadlineFrom = (minutes: number) => (minutes > 0 ? Date.now() + minutes * 60_000 : undefined);

/** "in 1 h 05 min", "in 4 min", "3 min ago" */
function relative(tr: T, at: number, now: number) {
  const mins = Math.round((at - now) / 60_000);
  const abs = Math.abs(mins);
  const text = abs >= 60 ? `${Math.floor(abs / 60)} h ${String(abs % 60).padStart(2, '0')} min` : `${abs} min`;
  return mins >= 0 ? tr('watch.in', { t: text }) : tr('watch.ago', { t: text });
}

/** What the server needs to word and send alerts in the user's language and country. */
function useServerExtras() {
  const app = useApp();
  const lang = useLang();
  const e = emergencyFor(app.profile.country);
  return { lang, country: app.profile.country, emergency: { general: e.general, police: e.police } };
}

/** Copy a just-taken photo into the watch's own folder so it survives app restarts. */
const keepPhoto = async (watchId: string, p: NewWatchPhoto): Promise<WatchPhoto> => ({
  ...p,
  uri: await persistMedia(p.uri, `watches/${watchId}`, `${p.id}.jpg`),
  uploaded: false,
});

/** Send any photos the server doesn't have yet; marks them saved. Returns false if it couldn't. */
function usePhotoSync() {
  const app = useApp();
  return async (watchId: string, serverId: string | undefined, photos: WatchPhoto[]) => {
    const pending = photos.filter((p) => !p.uploaded);
    if (!serverId || !pending.length) return !pending.length;
    try {
      await uploadWatchPhotos(serverId, pending);
      const done = new Set(pending.map((p) => p.id));
      app.updateWatchPhotos((list) => list.map((p) => (done.has(p.id) ? { ...p, uploaded: true } : p)), watchId);
      return true;
    } catch {
      return false;
    }
  };
}

export default function WatchScreen() {
  const app = useApp();
  const { watch } = app;
  const active = watch && !watch.endedAt;
  return active ? <ActiveWatch watch={watch} /> : <StartWatch />;
}

function StartWatch() {
  const app = useApp();
  const t = useT();
  const { gone } = useLocalSearchParams<{ gone?: string }>();
  const extras = useServerExtras();
  const [situation, setSituation] = useState<WatchSituation>('walking');
  const [note, setNote] = useState('');
  const [minutes, setMinutes] = useState(60);
  const [listening, setListening] = useState(true);
  const [notify, setNotify] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shots, setShots] = useState<NewWatchPhoto[]>([]);

  const start = async () => {
    setBusy(true);
    const id = uid();
    const photos: WatchPhoto[] = [];
    for (const s of shots) photos.push(await keepPhoto(id, s).catch(() => ({ ...s, uploaded: false })));
    const w: Watch = {
      id,
      createdAt: Date.now(),
      situation,
      note: note.trim() || undefined,
      listening,
      intervalMin: minutes,
      deadline: deadlineFrom(minutes),
      photos,
    };
    // Start locally first so code word listening begins at once, whatever the network does.
    app.setWatch(w);
    const location = await getFix({ fast: true, timeoutMs: 5000 }).catch(() => undefined);
    try {
      const res = await startWatchOnServer(w, { name: app.profile.name, gender: app.profile.gender, contacts: app.contacts, notify, location, ...extras });
      app.updateWatch({ serverId: res.id, syncError: undefined }, w.id);
    } catch {
      app.updateWatch({ syncError: 'Could not reach SafeNg' }, w.id);
    }
    setBusy(false);
  };

  return (
    <Screen>
      {gone ? <Banner tone="warn">{t('watch.gone')}</Banner> : null}
      <P muted>{t('watch.intro')}</P>

      <Card style={{ gap: space(2) }}>
        <H2>{t('watch.whatDoing')}</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {WATCH_SITUATIONS.map((key) => (
            <Chip key={key} label={situationLabel(t, key)} selected={situation === key} onPress={() => setSituation(key)} />
          ))}
        </View>
        <Field
          label={t('watch.details')}
          value={note}
          onChangeText={setNote}
          placeholder={t('watch.detailsPlaceholder')}
          maxLength={200}
          hint={t('watch.detailsHint')}
        />
      </Card>

      <Card style={{ gap: space(2) }}>
        <H2>{t('watch.timer')}</H2>
        <CheckinChips minutes={minutes} onChange={setMinutes} />
        <P muted>
          {minutes ? t('watch.timerHelp', { time: checkinLabel(t, minutes), grace: GRACE_MIN }) : t('watch.noTimerHelp')}
        </P>
      </Card>

      <WatchPhotos photos={shots} onAdd={(p) => setShots((s) => [...s, p])} onRemove={(id) => setShots((s) => s.filter((x) => x.id !== id))} />

      <Card>
        <Toggle label={t('watch.listen')} hint={t('watch.listenHint')} value={listening} onChange={setListening} />
        <Toggle label={t('watch.notify')} hint={t('watch.notifyHint')} value={notify} onChange={setNotify} />
      </Card>

      <Button title={t('watch.start')} onPress={start} loading={busy} />

      <QuizCard />
    </Screen>
  );
}

function ActiveWatch({ watch }: { watch: Watch }) {
  const app = useApp();
  const t = useT();
  const extras = useServerExtras();
  const [now, setNow] = useState(Date.now());
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string>();
  const [minutes, setMinutes] = useState(watch.intervalMin);
  const [busy, setBusy] = useState<'checkin' | 'end' | 'retry'>();
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string }>();
  const syncPhotos = usePhotoSync();
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const photos = watch.photos ?? [];
  const unsent = photos.filter((p) => !p.uploaded).length;

  const addPhoto = async (p: NewWatchPhoto) => {
    const kept = await keepPhoto(watch.id, p).catch(() => ({ ...p, uploaded: false }));
    app.updateWatchPhotos((list) => [...list, kept], watch.id);
    await resendPhotos([...photos, kept]);
  };
  const sending = useRef(false);
  const resendPhotos = async (list = photos) => {
    if (sending.current) return;
    sending.current = true;
    setPhotoBusy(true);
    setPhotoFailed(!(await syncPhotos(watch.id, watch.serverId, list)));
    setPhotoBusy(false);
    sending.current = false;
  };
  // Photos taken before the watch reached the server (or after it was restarted) go up as soon as it has an id.
  useEffect(() => {
    if (watch.serverId && unsent) resendPhotos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watch.serverId]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const overdue = !!watch.deadline && now > watch.deadline;
  const alertAt = watch.deadline ? watch.deadline + GRACE_MIN * 60_000 : undefined;

  // Checking in and ending both need the code word, so someone else can't silence the alert.
  const codeOk = () => {
    if (containsCodeWord(code, app.profile.codeWord)) return true;
    setCodeError(t('sos.wrongCode'));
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
      setMsg({ tone: 'success', text: deadline ? t('watch.checkedIn', { time: formatTime(deadline) }) : t('watch.checkedInNoTimer') });
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 404) {
        // The server no longer has this watch (already ended there, or from before a server move).
        // Nothing is watching it any more, so close it here too instead of failing forever.
        app.updateWatch({ endedAt: Date.now(), endedBy: 'user' }, watch.id);
        setBusy(undefined);
        return router.replace({ pathname: '/watch', params: { gone: '1' } });
      }
      // Reached the server but it said no (e.g. a timer that needs a paid plan): show why.
      const text = status && status < 500 && e instanceof Error ? e.message
        : alertAt ? t('watch.checkinFailedAt', { time: formatTime(alertAt) }) : t('watch.checkinFailed');
      setMsg({ tone: 'danger', text });
    }
    setBusy(undefined);
  };

  const end = async () => {
    if (!codeOk()) return;
    setBusy('end');
    if (watch.serverId) {
      try {
        await endWatchOnServer(watch.serverId);
      } catch (e) {
        // 404: the server has no such watch any more, so there is nothing left to stop there.
        if ((e as { status?: number }).status !== 404) {
          setBusy(undefined);
          return setMsg({ tone: 'danger', text: t('watch.endFailed') });
        }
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
      const res = await startWatchOnServer(fresh, { name: app.profile.name, gender: app.profile.gender, contacts: app.contacts, notify: false, location, ...extras });
      app.updateWatch({ serverId: res.id, deadline: fresh.deadline, syncError: undefined }, watch.id);
      // The new server watch has none of the photos yet: mark them unsent (the effect below sends them).
      app.updateWatchPhotos((list) => list.map((p) => ({ ...p, uploaded: false })), watch.id);
    } catch {
      app.updateWatch({ syncError: 'Could not reach SafeNg' }, watch.id);
    }
    setBusy(undefined);
  };

  return (
    <Screen>
      {watch.syncError ? (
        <Banner tone="warn">{t('watch.syncError')}</Banner>
      ) : null}
      {watch.syncError ? <Button title={t('watch.tryAgain')} variant="secondary" onPress={retry} loading={busy === 'retry'} /> : null}

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>{situationLabel(t, watch.situation)}</H2>
          <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('watch.onWatch')}</Text>
        </View>
        {watch.note ? <P>{watch.note}</P> : null}
        <P muted>
          {t('watch.started', { time: formatTime(watch.createdAt) })}
          {watch.listening ? t('watch.listeningSuffix') : ''}
        </P>
        {watch.listening ? <VoiceStatus /> : null}
        {watch.serverId ? <P style={{ color: colors.mint, fontWeight: '600' }}>{t('live.on')}</P> : null}
      </Card>

      <HideScreenButton />

      {watch.deadline ? (
        <Banner tone={overdue ? 'danger' : 'info'}>
          {overdue
            ? t('watch.overdue', { time: formatTime(alertAt!), rel: relative(t, alertAt!, now) })
            : t('watch.checkBy', { time: formatTime(watch.deadline), rel: relative(t, watch.deadline, now) })}
        </Banner>
      ) : (
        <Banner tone="info">{t('watch.noTimerBanner')}</Banner>
      )}

      <WatchPhotos
        photos={photos}
        onAdd={addPhoto}
        busy={photoBusy}
        status={
          !photos.length
            ? undefined
            : unsent
              ? photoBusy
                ? t('wphoto.sending', { n: unsent })
                : t('wphoto.notSent', { n: unsent })
              : t('wphoto.saved', { n: photos.length })
        }
      />
      {unsent && !photoBusy && (photoFailed || watch.serverId) ? <Button title={t('wphoto.retry')} variant="secondary" onPress={() => resendPhotos()} /> : null}

      <Button title={t('watch.raiseSos')} variant="danger" onPress={() => router.push({ pathname: '/sos', params: { trigger: 'button' } })} />

      <Card style={{ gap: space(2) }}>
        <H2>{t('watch.imOk')}</H2>
        <P muted>{t('watch.nextCheckin')}</P>
        <CheckinChips minutes={minutes} onChange={setMinutes} />
        <Field
          label={t('watch.codeWord')}
          value={code}
          onChangeText={(v) => {
            setCode(v);
            setCodeError(undefined);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          error={codeError}
          hint={t('watch.codeHint')}
        />
        <Button title={t('watch.checkIn')} onPress={checkIn} loading={busy === 'checkin'} disabled={!code} />
        <Button title={t('watch.end')} variant="ghost" onPress={end} loading={busy === 'end'} disabled={!code} />
        {msg ? <Banner tone={msg.tone}>{msg.text}</Banner> : null}
      </Card>

      <QuizCard />
    </Screen>
  );
}
