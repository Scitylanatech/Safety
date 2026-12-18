import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { Banner, Button, Card, H2, P, Screen } from '@/components/ui';
import { useT, type T } from '@/i18n';
import type { Key } from '@/i18n/en';
import { getPaymentInfo, type PaymentInfo } from '@/lib/api';
import { CONTACT_EMAIL } from '@/lib/contact';
import { formatTime } from '@/lib/util';
import { naira, PLAN_ORDER, usePlan, usePrices, useRefreshPlan } from '@/lib/plan';
import type { PlanKey } from '@/lib/types';
import { colors, space } from '@/theme';

const FEATURES: Record<PlanKey, Key[]> = {
  free: ['plan.f.sos', 'plan.f.ride', 'plan.f.watch', 'plan.f.voice'],
  silver: ['plan.f.everythingFree', 'plan.f.hotspots', 'plan.f.short', 'plan.f.contacts5', 'plan.f.audio90'],
  gold: ['plan.f.everythingSilver', 'plan.f.nearby', 'plan.f.team', 'plan.f.family'],
};
const ACCENT: Record<PlanKey, string> = { free: colors.muted, silver: '#C7D2E0', gold: '#F5C451' };
const planName = (t: T, p: PlanKey) => t(`plan.name.${p}` as Key);

/** Free / Silver / Gold: what each includes, and how to pay (bank transfer quoting the payment code). */
export default function PlansScreen() {
  const t = useT();
  const mine = usePlan();
  const refresh = useRefreshPlan();
  const [info, setInfo] = useState<PaymentInfo>();
  const [checking, setChecking] = useState(false);
  const [checkMsg, setCheckMsg] = useState<{ tone: 'success' | 'warn'; text: string }>();
  const [copied, setCopied] = useState<string>();
  const prices = usePrices(info?.prices);

  useEffect(() => {
    getPaymentInfo().then(setInfo).catch(() => {});
    refresh().catch(() => {}); // pick up a payment an admin just recorded
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Browser clipboard where there is one; on phones the values are selectable (long-press) instead.
  const canCopy = !!globalThis.navigator?.clipboard?.writeText;
  const copy = async (label: string, value: string) => {
    await globalThis.navigator?.clipboard?.writeText(value).catch(() => {});
    setCopied(label);
    setTimeout(() => setCopied(undefined), 2000);
  };

  const check = async () => {
    setChecking(true);
    setCheckMsg(undefined);
    try {
      const p = await refresh();
      if (p && p.plan !== 'free') setCheckMsg({ tone: 'success', text: t('plan.active', { plan: planName(t, p.plan), date: p.until ? formatTime(p.until) : '' }) });
      else setCheckMsg({ tone: 'warn', text: t('plan.notYet') });
    } catch {
      setCheckMsg({ tone: 'warn', text: t('plan.offline') });
    } finally {
      setChecking(false);
    }
  };

  return (
    <Screen>
      <Banner tone={mine.paid ? 'success' : 'info'}>
        {mine.paid
          ? mine.family
            ? t('plan.yoursFamily', { plan: planName(t, mine.plan) })
            : t('plan.yours', { plan: planName(t, mine.plan), date: mine.until ? formatTime(mine.until) : '' })
          : t('plan.yoursFree')}
      </Banner>

      {PLAN_ORDER.map((p) => (
        <Card key={p} style={{ gap: space(2), borderColor: mine.plan === p ? colors.mint : p === 'free' ? colors.border : ACCENT[p] }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={{ color: ACCENT[p], fontSize: 20, fontWeight: '800' }}>{planName(t, p)}</Text>
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>
              {p === 'free' ? t('plan.free') : t('plan.perMonth', { price: naira(prices.monthly[p]) })}
            </Text>
          </View>
          {p !== 'free' && prices.discount > 0 ? (
            <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('plan.perYear', { price: naira(prices.yearly[p]), percent: prices.discount })}</Text>
          ) : null}
          {FEATURES[p].map((f) => (
            <Text key={f} style={{ color: colors.text, fontSize: 15, lineHeight: 22 }}>
              ✓ {t(f)}
            </Text>
          ))}
          {mine.plan === p ? <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('plan.current')}</Text> : null}
        </Card>
      ))}

      <Card style={{ gap: space(3) }}>
        <H2>{t('plan.howTitle')}</H2>
        {info?.bank ? (
          <>
            <P>{t('plan.howBank')}</P>
            <Row label={t('plan.bank')} value={info.bank.bank} />
            <Row label={t('plan.accountName')} value={info.bank.accountName} />
            <Row label={t('plan.accountNumber')} value={info.bank.accountNumber} onCopy={canCopy ? () => copy('acct', info.bank!.accountNumber) : undefined} copied={copied === 'acct'} />
          </>
        ) : (
          <P>{t('plan.howContact')}</P>
        )}
        {mine.payCode ? (
          <Row label={t('plan.reference')} value={mine.payCode} strong onCopy={canCopy ? () => copy('code', mine.payCode!) : undefined} copied={copied === 'code'} />
        ) : (
          <P muted>{t('plan.noCode')}</P>
        )}
        <P muted>{t('plan.howAfter')}</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(4) }}>
          {info?.whatsapp ? (
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`https://wa.me/${info.whatsapp!.replace(/\D/g, '')}?text=${encodeURIComponent(t('plan.proofText', { code: mine.payCode ?? '' }))}`)}>
              <Text style={{ color: colors.mint, fontWeight: '700' }}>
                {t('plan.sendWhatsapp')}: {info.whatsapp}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="link"
            onPress={() => Linking.openURL(`mailto:${info?.email ?? CONTACT_EMAIL}?subject=${encodeURIComponent(`SafeNg plan payment ${mine.payCode ?? ''}`)}`)}
          >
            <Text style={{ color: colors.mint, fontWeight: '700' }}>{info?.email ?? CONTACT_EMAIL}</Text>
          </Pressable>
        </View>
        <Button title={t('plan.checkPaid')} variant="secondary" onPress={check} loading={checking} />
        {checkMsg ? <Banner tone={checkMsg.tone}>{checkMsg.text}</Banner> : null}
      </Card>
      <Pressable accessibilityRole="link" onPress={() => router.push('/donate')}>
        <P muted>
          {t('plan.donateLink')} <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('set.supportGo')}</Text>
        </P>
      </Pressable>
    </Screen>
  );
}

function Row({ label, value, strong, onCopy, copied }: { label: string; value: string; strong?: boolean; onCopy?: () => void; copied?: boolean }) {
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
      <Text style={{ color: colors.muted, width: 120, fontSize: 13 }}>{label}</Text>
      <Text selectable style={{ color: colors.text, flex: 1, fontSize: strong ? 20 : 16, fontWeight: strong ? '800' : '600', letterSpacing: strong ? 1 : 0 }}>
        {value}
      </Text>
      {onCopy ? (
        <Pressable accessibilityRole="button" onPress={onCopy} hitSlop={8}>
          <Text style={{ color: colors.mint, fontWeight: '700' }}>{copied ? t('plan.copied') : t('plan.copy')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
