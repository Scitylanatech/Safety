import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useT } from '@/i18n';
import { colors } from '@/theme';

const HOLD_MS = 1500;

// In phone browsers a long press selects text and opens the copy menu (or the iPhone callout).
// Holding SOS is a long press, so switch all of that off for the button.
const NO_SELECT = (Platform.OS === 'web' ? { userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'manipulation' } : {}) as ViewStyle;

/** Press-and-hold so the alarm is fast but not triggered by a pocket tap. */
export function HoldToSos({ onTrigger, size = SIZE }: { onTrigger: () => void; size?: number }) {
  const t = useT();
  const progress = useRef(new Animated.Value(0)).current;
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const buttonRef = useRef<unknown>(null);

  // Web: no context menu ("Copy", "Save", "Share") when the finger stays down.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = buttonRef.current as unknown as HTMLElement | null;
    if (!el?.addEventListener) return;
    const block = (e: Event) => e.preventDefault();
    el.addEventListener('contextmenu', block);
    el.addEventListener('selectstart', block);
    return () => {
      el.removeEventListener('contextmenu', block);
      el.removeEventListener('selectstart', block);
    };
  }, []);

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
    <View style={[s.wrap, NO_SELECT]}>
      <Pressable
        ref={buttonRef as never}
        onPressIn={start}
        onPressOut={cancel}
        accessibilityRole="button"
        accessibilityLabel={t('hold.a11yLabel')}
        accessibilityHint={t('hold.a11yHint')}
        style={[s.button, NO_SELECT, size !== SIZE && { width: size, height: size, borderRadius: size / 2, borderWidth: Math.round(size / 26) }]}
      >
        <Animated.View style={[s.fill, { height: fill }]} />
        <Text selectable={false} style={[s.big, NO_SELECT, size !== SIZE && { fontSize: Math.round(size * 0.26) }]}>SOS</Text>
        <Text selectable={false} style={[s.small, NO_SELECT, size < 160 && { fontSize: 12 }]}>{t('hold.small')}</Text>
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
