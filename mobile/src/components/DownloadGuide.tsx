import { useState } from 'react';
import { Text, View } from 'react-native';
import { Chip } from '@/components/ui';
import { useT } from '@/i18n';
import type { Key } from '@/i18n/en';
import { useInstall } from '@/lib/install';
import { colors, space } from '@/theme';

type Way = 'chromeAndroid' | 'chromeIos' | 'chromeDesktop' | 'safari';
const WAYS: Way[] = ['chromeAndroid', 'chromeIos', 'chromeDesktop', 'safari'];

const STEPS: Record<Way, { steps: Key[]; tip: Key }> = {
  chromeAndroid: { steps: ['guide.ca1', 'guide.ca2', 'guide.ca3', 'guide.ca4'], tip: 'guide.caTip' },
  chromeIos: { steps: ['guide.ci1', 'guide.ci2', 'guide.ci3', 'guide.ci4'], tip: 'guide.ciTip' },
  chromeDesktop: { steps: ['guide.cd1', 'guide.cd2', 'guide.cd3'], tip: 'guide.cdTip' },
  safari: { steps: ['install.ios1', 'install.ios2', 'install.ios3'], tip: 'guide.safariTip' },
};

/** Step-by-step "download the app" guide, opened on the phone and browser the person is using. */
export function DownloadGuide() {
  const t = useT();
  const { device, chrome } = useInstall();
  const mine: Way = device === 'android' ? 'chromeAndroid' : device === 'ios' ? (chrome ? 'chromeIos' : 'safari') : 'chromeDesktop';
  const [way, setWay] = useState<Way>(mine);
  const { steps, tip } = STEPS[way];

  return (
    <View style={{ gap: space(3) }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
        {WAYS.map((w) => (
          <Chip key={w} label={t(`guide.${w}`)} selected={way === w} onPress={() => setWay(w)} />
        ))}
      </View>
      <View style={{ gap: space(3), backgroundColor: colors.surfaceAlt, borderRadius: 12, padding: space(4) }}>
        {way === mine ? <Text style={{ color: colors.mint, fontWeight: '700', fontSize: 13 }}>✓ {t('guide.yours')}</Text> : null}
        {steps.map((key, i) => (
          <View key={key} style={{ flexDirection: 'row', gap: space(3) }}>
            <Text style={{ color: colors.onMint, backgroundColor: colors.mint, width: 26, height: 26, borderRadius: 13, textAlign: 'center', lineHeight: 26, fontWeight: '800', overflow: 'hidden' }}>
              {i + 1}
            </Text>
            <Text style={{ color: colors.text, flex: 1, fontSize: 15, lineHeight: 22 }}>{t(key)}</Text>
          </View>
        ))}
        <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>💡 {t(tip)}</Text>
      </View>
    </View>
  );
}
