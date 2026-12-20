import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { Card, H2, P, Screen } from '@/components/ui';
import { useT } from '@/i18n';
import { getDonateInfo, type DonateInfo } from '@/lib/api';
import { CONTACT_EMAIL } from '@/lib/contact';
import { isSignedUp, useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

// Shown until the server answers (and if it can't be reached).
const FALLBACK: DonateInfo = { bank: 'GTBank (Guaranty Trust Bank)', accountNumber: '0560715991', accountName: 'Scitylana', swift: 'GTBINGLA', email: CONTACT_EMAIL };

/** Anyone, on any plan, can support SafeNg with a bank transfer, from Nigeria or abroad. */
export default function Donate() {
  const app = useApp();
  const t = useT();
  const [info, setInfo] = useState<DonateInfo>(FALLBACK);
  const [copied, setCopied] = useState<string>();

  useEffect(() => {
    getDonateInfo().then(setInfo, () => {});
  }, []);

  const canCopy = !!globalThis.navigator?.clipboard?.writeText;
  const copy = (label: string, value: string) => {
    globalThis.navigator?.clipboard?.writeText(value).catch(() => {});
    setCopied(label);
    setTimeout(() => setCopied(undefined), 2000);
  };
  const row = (key: string, label: string, value: string, strong?: boolean) => (
    <CopyRow label={label} value={value} strong={strong} onCopy={canCopy ? () => copy(key, value) : undefined} copied={copied === key} copyText={t('plan.copy')} copiedText={t('plan.copied')} />
  );
  const email = info.email || CONTACT_EMAIL;

  return (
    <Screen>
      <Card style={{ gap: space(2), borderColor: colors.mint }}>
        <H2>{t('donate.title')} 💚</H2>
        <P>{t('donate.body')}</P>
      </Card>

      <Card style={{ gap: space(3) }}>
        <H2>{t('donate.local')}</H2>
        {row('bank', t('plan.bank'), info.bank)}
        {row('name', t('plan.accountName'), info.accountName)}
        {row('acct', t('plan.accountNumber'), info.accountNumber, true)}
      </Card>

      <Card style={{ gap: space(3) }}>
        <H2>{t('donate.intl')} 🌍</H2>
        <P muted>{t('donate.intlBody')}</P>
        {row('swift', t('donate.swift'), info.swift, true)}
        {info.usdAccount ? row('usd', t('donate.usd'), info.usdAccount) : row('acct2', t('plan.accountNumber'), info.accountNumber)}
      </Card>

      <Card style={{ gap: space(2) }}>
        <P muted>{t('donate.tell')}</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(4) }}>
          {info.whatsapp ? (
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`https://wa.me/${info.whatsapp!.replace(/\D/g, '')}?text=${encodeURIComponent(t('donate.tellText'))}`)}>
              <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('plan.sendWhatsapp')}</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${email}?subject=${encodeURIComponent(t('donate.tellText'))}`)}>
            <Text style={{ color: colors.mint, fontWeight: '700' }}>{email}</Text>
          </Pressable>
        </View>
        <P>{t('donate.thanks')}</P>
      </Card>

      {/* This page is open to everyone; Plans needs an account. */}
      {isSignedUp(app) ? (
        <Pressable accessibilityRole="link" onPress={() => router.push('/plans')}>
          <P muted>
            {t('donate.notPlan')} <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('plan.seePlans')}</Text>
          </P>
        </Pressable>
      ) : null}
    </Screen>
  );
}

function CopyRow(p: { label: string; value: string; strong?: boolean; onCopy?: () => void; copied?: boolean; copyText: string; copiedText: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
      <Text style={{ color: colors.muted, width: 120, fontSize: 13 }}>{p.label}</Text>
      <Text selectable style={{ color: colors.text, flex: 1, fontSize: p.strong ? 20 : 16, fontWeight: p.strong ? '800' : '600', letterSpacing: p.strong ? 1 : 0 }}>
        {p.value}
      </Text>
      {p.onCopy ? (
        <Pressable accessibilityRole="button" onPress={p.onCopy} hitSlop={8}>
          <Text style={{ color: colors.mint, fontWeight: '700' }}>{p.copied ? p.copiedText : p.copyText}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
