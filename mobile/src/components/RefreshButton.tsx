import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, View } from 'react-native';
import { useT } from '@/i18n';
import { colors } from '@/theme';

const SIZE = 36;

/** True when SafeNg runs as an installed app (home screen), where the browser's own reload button is gone. */
export function isInstalledApp() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return !!nav.standalone || !!window.matchMedia?.('(display-mode: standalone)').matches || !!window.matchMedia?.('(display-mode: fullscreen)').matches;
}

/**
 * Refresh for the installed app: the SafeNg shield inside a "refresh" ring. Tapping it spins the ring,
 * fetches the newest version of the app, then reloads.
 */
export function RefreshButton() {
  const t = useT();
  const [show] = useState(isInstalledApp);
  const [busy, setBusy] = useState(false);
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!busy) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 700, easing: Easing.linear, useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [busy, spin]);

  if (!show) return null;

  const refresh = async () => {
    if (busy) return;
    setBusy(true);
    Animated.sequence([
      Animated.timing(pulse, { toValue: 0.8, duration: 120, useNativeDriver: false }),
      Animated.spring(pulse, { toValue: 1, friction: 3, useNativeDriver: false }),
    ]).start();
    try {
      // Ask the service worker for the newest app files first, so the reload shows the latest SafeNg.
      const reg = await navigator.serviceWorker?.getRegistration?.();
      await Promise.race([reg?.update(), new Promise((r) => setTimeout(r, 2500))]);
    } catch {
      // offline or no service worker: a plain reload still helps
    }
    setTimeout(() => window.location.reload(), 350);
  };

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Pressable
      onPress={refresh}
      accessibilityRole="button"
      accessibilityLabel={t('refresh.label')}
      hitSlop={10}
      style={({ pressed }) => ({ marginRight: 8, opacity: pressed ? 0.7 : 1 })}
    >
      <Animated.View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pulse }] }}>
        {/* The refresh ring: an open circle with an arrow head, turning while it reloads. */}
        <Animated.View
          style={{
            position: 'absolute',
            width: SIZE,
            height: SIZE,
            borderRadius: SIZE / 2,
            borderWidth: 2.5,
            borderColor: colors.mint,
            borderTopColor: 'transparent',
            transform: [{ rotate }],
          }}
        >
          <View
            style={{
              position: 'absolute',
              top: -1,
              right: 2,
              width: 0,
              height: 0,
              borderLeftWidth: 5,
              borderRightWidth: 5,
              borderBottomWidth: 8,
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
              borderBottomColor: colors.mint,
              transform: [{ rotate: '35deg' }],
            }}
          />
        </Animated.View>
        <Image source={require('../../assets/mark.png')} style={{ width: 20, height: 20 }} accessibilityIgnoresInvertColors />
      </Animated.View>
    </Pressable>
  );
}
