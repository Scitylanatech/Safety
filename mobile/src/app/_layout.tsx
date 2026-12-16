import { Stack, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Image, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { UserSync } from '@/components/UserSync';
// Loaded at startup so the browser's one-time install event is never missed.
import '@/lib/install';
import { useCodeWordListener } from '@/hooks/useCodeWordListener';
import { AppStoreProvider, useApp } from '@/state/AppStore';
import { useT } from '@/i18n';
import { colors } from '@/theme';

/** While a ride or safety watch is active (and the user opted in), listen for the code word anywhere in the app. */
function CodeWordGuard() {
  const { ride, watch, incident, profile } = useApp();
  const pathname = usePathname();
  const rideListening = !!ride && !ride.endedAt && ride.listening;
  const watchListening = !!watch && !watch.endedAt && watch.listening;
  const sosActive = !!incident && !incident.resolvedAt;
  const enabled = (rideListening || watchListening) && !sosActive && pathname !== '/sos' && pathname !== '/ride/new';
  useCodeWordListener(enabled, profile.codeWord, () => router.push({ pathname: '/sos', params: { trigger: 'voice' } }));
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
  const { loaded } = useApp();
  const t = useT();
  if (!loaded) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
        <ActivityIndicator color={colors.mint} />
      </View>
    );
  }
  return (
    <>
      <CodeWordGuard />
      <UserSync />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="index" options={{ title: 'SafeNg', headerTitle: () => <BrandTitle /> }} />
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ title: t('nav.setup') }} />
        <Stack.Screen name="contacts" options={{ title: t('nav.contacts') }} />
        <Stack.Screen name="ride/index" options={{ title: t('nav.ride') }} />
        <Stack.Screen name="ride/new" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="watch" options={{ title: t('nav.watch') }} />
        <Stack.Screen name="report" options={{ title: t('nav.report') }} />
        <Stack.Screen name="settings" options={{ title: t('nav.settings') }} />
        <Stack.Screen
          name="sos"
          options={{ title: t('nav.sosActive'), headerBackVisible: false, gestureEnabled: false, headerStyle: { backgroundColor: colors.redDark } }}
        />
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
