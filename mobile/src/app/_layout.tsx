import { Stack, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { UserSync } from '@/components/UserSync';
import { NearbySync } from '@/components/NearbySync';
import { LiveLocation } from '@/components/LiveLocation';
import { PullToRefresh, RefreshButton } from '@/components/RefreshButton';
// Loaded at startup so the browser's one-time install event is never missed.
import '@/lib/install';
import '@/lib/mediaKeeper';
// Registers the background location task at start-up (apps only; nothing on the web).
import '@/lib/backgroundLocation';
import { setGuardState, speechLocale, useCodeWordListener } from '@/hooks/useCodeWordListener';
import { AppStoreProvider, isSignedUp, useApp } from '@/state/AppStore';
import { SPEECH_LOCALES, useLang, useT } from '@/i18n';
import { colors } from '@/theme';

/** While a ride or safety watch is active (and the user opted in), listen for the code word anywhere in the app. */
function CodeWordGuard() {
  const { ride, watch, incident, profile } = useApp();
  const pathname = usePathname();
  const rideListening = !!ride && !ride.endedAt && ride.listening;
  const watchListening = !!watch && !watch.endedAt && watch.listening;
  const sosActive = !!incident && !incident.resolvedAt;
  // Not on the voice test screen either: it runs its own listener, and two at once would fight over the mic.
  const enabled = (rideListening || watchListening) && !sosActive && pathname !== '/sos' && pathname !== '/ride/new' && pathname !== '/voice';
  const lang = useLang();
  const [retryKey, setRetryKey] = useState(0);
  const status = useCodeWordListener({
    enabled,
    codeWord: profile.codeWord,
    repeats: profile.codeRepeat ?? 1,
    locale: speechLocale(SPEECH_LOCALES[lang], profile.country),
    retryKey,
    onDetected: () => router.push({ pathname: '/sos', params: { trigger: 'voice' } }),
  });
  const retry = useCallback(() => setRetryKey((k) => k + 1), []);
  useEffect(() => setGuardState({ status, retry }), [status, retry]);
  return null;
}

/** Logo mark + wordmark for the home screen header. */
function BrandTitle() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="header" accessibilityLabel="SafeNg">
      <Image source={require('../../assets/mark.png')} style={{ width: 28, height: 28 }} />
      <Text style={{ color: colors.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.5 }}>safeng</Text>
    </View>
  );
}

function Root() {
  const { loaded, profile, account, watch } = useApp();
  const t = useT();
  const pathname = usePathname();
  if (!loaded) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
        <ActivityIndicator color={colors.mint} />
      </View>
    );
  }
  // Until someone has signed up, only the pages outside the guards open; any other link goes to
  // home, which sends them to sign up. People who were already set up can always raise an SOS,
  // and check in on a safety watch that is already running.
  const signedUp = isSignedUp({ profile, account });
  const ready = signedUp && profile.onboarded;
  return (
    <>
      <CodeWordGuard />
      <UserSync />
      <NearbySync />
      <LiveLocation />
      <PullToRefresh disabled={pathname === '/sos' || pathname === '/ride/new'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerRight: () => <RefreshButton />,
        }}
      >
        <Stack.Screen name="index" options={{ title: 'SafeNg', headerTitle: () => <BrandTitle /> }} />
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="signup" options={{ title: t('signup.title') }} />
        <Stack.Screen name="login" options={{ title: t('login.title') }} />
        <Stack.Screen name="download" options={{ title: t('nav.download') }} />
        <Stack.Screen name="donate" options={{ title: t('nav.donate') }} />
        <Stack.Protected guard={signedUp}>
          <Stack.Screen name="onboarding" options={{ title: t('nav.setup') }} />
          <Stack.Screen name="plans" options={{ title: t('nav.plans') }} />
        </Stack.Protected>
        <Stack.Protected guard={ready}>
          <Stack.Screen name="contacts" options={{ title: t('nav.contacts') }} />
          <Stack.Screen name="ride/index" options={{ title: t('nav.ride') }} />
          <Stack.Screen name="ride/new" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
          <Stack.Screen name="report" options={{ title: t('nav.report') }} />
          <Stack.Screen name="settings" options={{ title: t('nav.settings') }} />
          <Stack.Screen name="voice" options={{ title: t('nav.voice') }} />
          <Stack.Screen name="sos-test" options={{ title: t('nav.sosTest') }} />
          <Stack.Screen name="hotspots" options={{ title: t('nav.hotspots') }} />
          <Stack.Screen name="quiz" options={{ title: t('nav.quiz') }} />
        </Stack.Protected>
        <Stack.Protected guard={ready || (!!watch && !watch.endedAt)}>
          <Stack.Screen name="watch" options={{ title: t('nav.watch') }} />
        </Stack.Protected>
        <Stack.Protected guard={profile.onboarded}>
          <Stack.Screen
            name="sos"
            options={{ title: t('nav.sosActive'), headerBackVisible: false, gestureEnabled: false, headerStyle: { backgroundColor: colors.redDark }, headerRight: () => null }}
          />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function Layout() {
  return (
    <SafeAreaProvider>
      <AppStoreProvider>
        <StatusBar style="light" />
        <Root />
      </AppStoreProvider>
    </SafeAreaProvider>
  );
}
