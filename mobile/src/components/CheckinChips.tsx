import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useT } from '@/i18n';
import { CHECKIN_OPTIONS, checkinLabel } from '@/lib/emergency';
import { FREE_MIN_CHECKIN, naira, usePlan, usePrices } from '@/lib/plan';
import { colors, space } from '@/theme';
import { Chip } from './ui';

/** Check-in timer choices. 5 and 10 minutes are Silver/Gold: on Free they show a lock and explain the plans. */
export function CheckinChips({ minutes, onChange }: { minutes: number; onChange: (m: number) => void }) {
  const t = useT();
  const { shortCheckins } = usePlan();
  const { monthly } = usePrices();
  const [askedPlan, setAskedPlan] = useState(false);
  const locked = (m: number) => m > 0 && m < FREE_MIN_CHECKIN && !shortCheckins;
  return (
    <View style={{ gap: space(2) }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
        {CHECKIN_OPTIONS.map((m) => (
          <Chip
            key={m}
            label={locked(m) ? `🔒 ${checkinLabel(t, m)}` : checkinLabel(t, m)}
            selected={minutes === m}
            onPress={() => (locked(m) ? setAskedPlan(true) : (setAskedPlan(false), onChange(m)))}
          />
        ))}
      </View>
      {askedPlan ? (
        <View style={{ borderColor: colors.amber, borderWidth: 1, borderRadius: 12, padding: space(3), gap: space(2), backgroundColor: colors.amber + '18' }}>
          <Text style={{ color: colors.text }}>{t('plan.shortCheckinsLocked', { silver: naira(monthly.silver), gold: naira(monthly.gold) })}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/plans')}>
            <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('plan.seePlans')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
