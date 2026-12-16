import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useGuardState } from '@/hooks/useCodeWordListener';
import { useT } from '@/i18n';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

/** Under a ride or safety watch that listens for the code phrase: is the microphone actually on? */
export function VoiceStatus() {
  const t = useT();
  const { profile } = useApp();
  const { status, retry } = useGuardState();
  const times = profile.codeRepeat ?? 1;
  const ok = status === 'listening';
  const broken = status === 'unavailable' || status === 'denied';
  return (
    <View style={{ gap: space(1) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: ok ? colors.red : broken ? colors.amber : colors.muted }} />
        <Text style={{ color: broken ? colors.amber : colors.text, flex: 1 }}>
          {ok
            ? t('voice.guard.listening', { phrase: profile.codeWord, times })
            : broken
              ? t(status === 'denied' ? 'voice.guard.denied' : 'voice.guard.unavailable')
              : t('voice.status.starting')}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: space(4) }}>
        {status === 'denied' ? (
          <Pressable accessibilityRole="button" onPress={retry}>
            <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('voice.guard.tapToStart')}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => router.push('/voice')}>
          <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('voice.guard.test')}</Text>
        </Pressable>
      </View>
    </View>
  );
}
