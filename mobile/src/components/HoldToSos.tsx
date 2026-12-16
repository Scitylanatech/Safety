import * as Haptics from 'expo-haptics';
import { useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '@/i18n';
import { colors } from '@/theme';

const HOLD_MS = 1500;

/** Press-and-hold so the alarm is fast but not triggered by a pocket tap. */
export function HoldToSos({ onTrigger, size = SIZE }: { onTrigger: () => void; size?: number }) {
  const t = useT();
  const progress = useRef(new Animated.Value(0)).current;
  const anim = useRef<Animated.CompositeAnimation | null>(null);

  const start = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    anim.current = Animated.timing(progress, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: false });
    anim.current.start(({ finished }) => {
      if (finished) {
        progress.setValue(0);
        onTrigger();
      }
    });
  };
  const cancel = () => {
    anim.current?.stop();
    Animated.timing(progress, { toValue: 0, duration: 150, useNativeDriver: false }).start();
  };

  const fill = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <View style={s.wrap}>
      <Pressable
        onPressIn={start}
        onPressOut={cancel}
        accessibilityRole="button"
        accessibilityLabel={t('hold.a11yLabel')}
        accessibilityHint={t('hold.a11yHint')}
        style={[s.button, size !== SIZE && { width: size, height: size, borderRadius: size / 2, borderWidth: Math.round(size / 26) }]}
      >
        <Animated.View style={[s.fill, { height: fill }]} />
        <Text style={[s.big, size !== SIZE && { fontSize: Math.round(size * 0.26) }]}>SOS</Text>
        <Text style={[s.small, size < 160 && { fontSize: 12 }]}>{t('hold.small')}</Text>
      </Pressable>
    </View>
  );
}

const SIZE = 210;
const s = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: 12 },
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 8,
    borderColor: colors.redDark,
    shadowColor: colors.red,
    shadowOpacity: 0.6,
    shadowRadius: 24,
    elevation: 12,
  },
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.redDark },
  big: { color: '#fff', fontSize: 54, fontWeight: '900', letterSpacing: 2 },
  small: { color: '#fff', fontSize: 14, fontWeight: '600', opacity: 0.9 },
});
