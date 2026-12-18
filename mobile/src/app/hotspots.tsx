import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { Banner, Button, Card, Chip, H2, P, Screen } from '@/components/ui';
import { useLang, useT, type T } from '@/i18n';
import { en, type Key } from '@/i18n/en';
import { API_URL, getHotspots, type HotspotCell, type Hotspots } from '@/lib/api';
import { getFix } from '@/lib/location';
import { hasHotspots, naira, usePlan, usePrices } from '@/lib/plan';
import { formatTime } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

const RANGES = [1, 7, 30, 90];
const REFRESH_MS = 60_000;

// Reports store the English category name; show it in the reader's language when we know it.
const CAT_KEYS = Object.fromEntries(
  Object.entries(en)
    .filter(([k]) => k.startsWith('report.cat.'))
    .map(([k, v]) => [v, k as Key]),
);
const catName = (t: T, name: string) => (CAT_KEYS[name] ? t(CAT_KEYS[name]) : name);

/** Live map of recent crime reports and SOS alerts, grouped into areas of about 500 m (Silver and Gold). */
export default function HotspotsScreen() {
  const t = useT();
  const lang = useLang();
  const app = useApp();
  const plan = usePlan();
  const { monthly } = usePrices();
  const token = app.account.token;
  const allowed = hasHotspots(plan.plan);
  const [days, setDays] = useState(7);
  const [data, setData] = useState<Hotspots>();
  const [error, setError] = useState<string>();
  const [here, setHere] = useState<{ lat: number; lng: number }>();
  const [locating, setLocating] = useState(true);
  const busy = useRef(false);

  useEffect(() => {
    if (!allowed) return;
    getFix({ fast: true, timeoutMs: 8000 })
      .then((p) => p && setHere({ lat: p.lat, lng: p.lng }))
      .catch(() => {})
      .finally(() => setLocating(false));
  }, [allowed]);

  const load = useCallback(async () => {
    if (!allowed || !token || busy.current) return;
    busy.current = true;
    try {
      setData(await getHotspots(token, days, here));
      setError(undefined);
    } catch (e) {
      const status = (e as { status?: number }).status;
      setError(status === 402 || status === 401 ? t('hot.locked') : t('test.offline'));
    } finally {
      busy.current = false;
    }
  }, [allowed, token, days, here, t]);

  useEffect(() => {
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  if (!allowed) {
    return (
      <Screen>
        <Card style={{ gap: space(2), borderColor: colors.amber }}>
          <H2>🗺️ {t('hot.title')}</H2>
          <P>{t('hot.pitch')}</P>
          <P muted>{t('hot.lockedBody', { silver: naira(monthly.silver), gold: naira(monthly.gold) })}</P>
          <Button title={t('plan.seePlans')} onPress={() => router.push('/plans')} />
        </Card>
      </Screen>
    );
  }

  // The map page reads the token from after "#", which browsers never send to the server.
  const hash = `t=${encodeURIComponent(token ?? '')}&days=${days}${here ? `&lat=${here.lat.toFixed(4)}&lng=${here.lng.toFixed(4)}` : ''}`;
  const mapUrl = `${API_URL}/hotspots/map?lang=${lang}#${hash}`;
  const near = data?.near;

  return (
    <Screen>
      <Card style={{ gap: space(2) }}>
        <H2>🗺️ {t('hot.title')}</H2>
        <P muted>{t('hot.body')}</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {RANGES.map((d) => (
            <Chip key={d} label={d === 1 ? t('hot.day') : t('hot.days', { days: d })} selected={days === d} onPress={() => setDays(d)} />
          ))}
        </View>
      </Card>

      {Platform.OS === 'web' ? (
        <View style={{ height: 420, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}>
          {/* key: reload the map when the range or location changes */}
          <iframe key={hash} src={`${mapUrl}&embed=1`} title={t('hot.title')} style={{ border: 0, width: '100%', height: '100%' }} />
        </View>
      ) : (
        <Button title={t('hot.openMap')} onPress={() => Linking.openURL(mapUrl)} />
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(3) }}>
        <Text style={{ color: colors.muted }}>
          <Text style={{ color: '#e5322d' }}>●</Text> {t('hot.legendSos')}
        </Text>
        <Text style={{ color: colors.muted }}>
          <Text style={{ color: '#f79009' }}>●</Text> {t('hot.legendReports')}
        </Text>
      </View>

      {error ? <Banner tone="warn">{error}</Banner> : null}

      <Card style={{ gap: space(2) }}>
        <H2>{t('hot.nearTitle', { km: data?.nearKm ?? 10 })}</H2>
        {!here ? (
          <P muted>{locating ? t('hot.locating') : t('hot.noLocation')}</P>
        ) : !data ? (
          <P muted>{t('hot.loading')}</P>
        ) : near && near.length ? (
          near.slice(0, 10).map((c, i) => <NearRow key={`${c.lat},${c.lng}`} c={c} first={i === 0} t={t} />)
        ) : (
          <P muted>{t('hot.nearNone', { km: data.nearKm })}</P>
        )}
        {data ? <P muted>{t('hot.updated', { time: formatTime(data.updatedAt) })}</P> : null}
      </Card>

      <Pressable accessibilityRole="link" onPress={() => router.push('/report')}>
        <P muted>
          {t('hot.reportHint')} <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('home.report')} ›</Text>
        </P>
      </Pressable>
    </Screen>
  );
}

function NearRow({ c, first, t }: { c: HotspotCell; first: boolean; t: T }) {
  const parts = [c.reports ? t('hot.reports', { count: c.reports }) : '', c.sos ? t('hot.sos', { count: c.sos }) : ''].filter(Boolean).join(' · ');
  return (
    <View style={{ gap: 2, paddingTop: first ? 0 : space(2), borderTopWidth: first ? 0 : 1, borderTopColor: colors.border }}>
      <Text style={{ color: colors.text, fontWeight: '700' }}>
        {t('hot.away', { km: c.km ?? 0 })} · {parts}
      </Text>
      {c.top.length ? <Text style={{ color: colors.muted }}>{c.top.map((x) => catName(t, x.name)).join(', ')}</Text> : null}
      <Text style={{ color: c.last24h ? colors.amber : colors.muted, fontSize: 13 }}>
        {c.last24h ? `${t('hot.last24', { count: c.last24h })} · ` : ''}
        {t('hot.latest', { time: formatTime(c.lastAt) })}
      </Text>
    </View>
  );
}
