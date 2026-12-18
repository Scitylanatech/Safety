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

/** Fetch the newest app files from the service worker, then reload. */
export async function refreshApp() {
  try {
    // Ask the service worker for the newest app files first, so the reload shows the latest SafeNg.
    const reg = await navigator.serviceWorker?.getRegistration?.();
    await Promise.race([reg?.update(), new Promise((r) => setTimeout(r, 2500))]);
  } catch {
    // offline or no service worker: a plain reload still helps
  }
  setTimeout(() => window.location.reload(), 350);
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
    await refreshApp();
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

const PULL_AT = 80; // how far (after resistance) a pull must go to refresh

/**
 * Pull down to refresh in the installed app, where the browser's own pull-to-refresh is gone.
 * Works when the page is scrolled to the top; shows the shield in a ring that turns as you pull.
 * Off on the SOS and new-ride screens, and inside pop-ups like the camera, so nothing important is lost.
 */
export function PullToRefresh({ disabled }: { disabled?: boolean }) {
  const [on] = useState(isInstalledApp);
  const off = useRef(disabled);
  off.current = disabled;

  useEffect(() => {
    if (!on) return;
    const ring = document.createElement('div');
    ring.setAttribute('aria-hidden', 'true');
    ring.style.cssText =
      'position:fixed;left:50%;top:0;z-index:9999;width:40px;height:40px;margin-left:-20px;border-radius:50%;' +
      'background:#121B2C;box-shadow:0 4px 14px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;' +
      'pointer-events:none;opacity:0;transform:translateY(-50px)';
    ring.innerHTML =
      '<div style="position:absolute;inset:5px;border-radius:50%;border:3px solid #3EE6B5;border-top-color:transparent"></div>' +
      '<img src="/icon-192.png" alt="" style="width:20px;height:20px;border-radius:5px">';
    if (document.documentElement.getAttribute('data-discreet') === '1') ring.querySelector('img')!.setAttribute('src', '/icon-discreet-192.png');
    document.body.appendChild(ring);
    const arc = ring.firstElementChild as HTMLElement;

    let startY: number | null = null;
    let pull = 0;
    let busy = false;

    const atTop = (el: Element | null) => {
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        if (n.scrollTop > 0) return false;
      }
      return (document.scrollingElement?.scrollTop ?? 0) <= 0;
    };
    const show = (d: number, anim = false) => {
      ring.style.transition = anim ? 'transform .25s, opacity .25s' : 'none';
      ring.style.opacity = String(Math.min(1, d / PULL_AT));
      ring.style.transform = `translateY(${Math.min(d, PULL_AT + 20) - 20}px)`;
      arc.style.transform = `rotate(${d * 4}deg)`;
    };

    const onStart = (e: TouchEvent) => {
      const target = e.target as Element;
      if (busy || off.current || e.touches.length !== 1) return;
      if (target.closest('[aria-modal="true"],[role="dialog"],textarea,input,video')) return;
      startY = atTop(target) ? e.touches[0].clientY : null;
      pull = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (startY === null || busy) return;
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0) {
        pull = 0;
        show(0);
        return;
      }
      pull = dy * 0.5;
      show(pull);
    };
    const onEnd = () => {
      if (startY === null || busy) return;
      startY = null;
      if (pull >= PULL_AT) {
        busy = true;
        show(PULL_AT, true);
        arc.animate?.([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 700, iterations: Infinity });
        refreshApp();
      } else show(0, true);
      pull = 0;
    };
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: true });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
      ring.remove();
    };
  }, [on]);

  return null;
}
