import { useState } from 'react';
import { Image, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useT, type Key } from '@/i18n';
import { colors, radius, space } from '@/theme';
import { Button } from './ui';

/** The guided tour of SafeNg: one card per feature, with Back / Next / Skip. */
type Step = { icon: string; title: Key; body: Key; art?: 'hidden'; webOnly?: boolean };
const ALL_STEPS: Step[] = [
  { icon: '👋', title: 'tour.welcomeTitle', body: 'tour.welcomeBody' },
  { icon: '🆘', title: 'tour.sosTitle', body: 'tour.sosBody' },
  { icon: '🗣️', title: 'tour.codeTitle', body: 'tour.codeBody' },
  { icon: '🧪', title: 'tour.testTitle', body: 'tour.testBody' },
  { icon: '🛡️', title: 'tour.watchTitle', body: 'tour.watchBody' },
  { icon: '🚗', title: 'tour.rideTitle', body: 'tour.rideBody' },
  { icon: '📍', title: 'tour.liveTitle', body: 'tour.liveBody' },
  { icon: '📝', title: 'tour.reportTitle', body: 'tour.reportBody' },
  // The disguised icon is a web-app feature (the installed app takes its icon from the page).
  { icon: '🙈', title: 'tour.hideTitle', body: 'tour.hideBody', art: 'hidden', webOnly: true },
  { icon: '📲', title: 'tour.doneTitle', body: 'tour.doneBody' },
];
const STEPS = ALL_STEPS.filter((s) => !s.webOnly || Platform.OS === 'web');

/** A phone home screen where SafeNg sits among the other apps as a plain "Quiz", with SafeNg → Quiz above. */
function HiddenAppArt() {
  const t = useT();
  const apps = [
    { c: '#3B82F6', l: 'Mail' }, { c: '#F59E0B', l: 'Notes' }, { c: '#10B981', l: 'Chat' }, { c: '#EF4444', l: 'Music' },
    { c: '#8B5CF6', l: 'Photos' }, { quiz: true, l: 'Quiz' }, { c: '#64748B', l: 'Clock' }, { c: '#0EA5E9', l: 'Maps' },
  ];
  const icon = (uri: string) => <Image source={{ uri }} style={{ width: 44, height: 44, borderRadius: 11 }} />;
  return (
    <View style={{ alignItems: 'center', gap: space(3), width: '100%' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
        <View style={{ alignItems: 'center', gap: 2 }}>{icon('/icon-192.png')}<Text style={{ color: colors.muted, fontSize: 11 }}>SafeNg</Text></View>
        <Text style={{ color: colors.mint, fontSize: 22, fontWeight: '800' }}>➜</Text>
        <View style={{ alignItems: 'center', gap: 2 }}>
          <View style={{ borderRadius: 11, backgroundColor: '#2c4a6e' }}>{icon('/icon-discreet-192.png')}</View>
          <Text style={{ color: colors.muted, fontSize: 11 }}>Quiz</Text>
        </View>
        <Text style={{ color: colors.mint, fontSize: 15, fontWeight: '800' }}>{t('tour.hideOr')}</Text>
        <View style={{ alignItems: 'center', gap: 2 }}>
          <View style={{ width: 44, height: 44, borderRadius: 11, backgroundColor: '#2c4a6e', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 22 }}>🖼️</Text>
          </View>
          <Text style={{ color: colors.muted, fontSize: 11 }}>{t('tour.hidePhoto')}</Text>
        </View>
      </View>
      <View
        accessibilityLabel={t('tour.hideArtLabel')}
        style={{ width: 220, borderRadius: 26, borderWidth: 3, borderColor: '#334155', padding: space(3), backgroundColor: '#2c4a6e', overflow: 'hidden' }}
      >
        <View style={{ position: 'absolute', top: -40, right: -40, width: 160, height: 160, borderRadius: 80, backgroundColor: '#3d6a8f', opacity: 0.6 }} />
        <View style={{ position: 'absolute', bottom: -50, left: -30, width: 170, height: 170, borderRadius: 85, backgroundColor: '#1e3a5f', opacity: 0.8 }} />
        <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700', textAlign: 'center', marginBottom: space(2) }}>9:41</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space(3) }}>
          {apps.map((a) => (
            <View key={a.l} style={{ width: 44, alignItems: 'center', gap: 2 }}>
              {a.quiz ? (
                <View style={{ borderRadius: 11, borderWidth: 2, borderColor: colors.mint }}>{icon('/icon-discreet-192.png')}</View>
              ) : (
                <View style={{ width: 44, height: 44, borderRadius: 11, backgroundColor: a.c }} />
              )}
              <Text style={{ color: '#fff', fontSize: 10, fontWeight: a.quiz ? '800' : '500' }}>{a.l}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

export function AppTour({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  const close = () => {
    setI(0);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: 'rgba(3,8,18,0.82)', justifyContent: 'center', padding: space(4) }}>
        <View
          accessibilityRole="summary"
          style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.mint, padding: space(5), maxHeight: '90%', maxWidth: 480, width: '100%', alignSelf: 'center' }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: colors.muted, fontWeight: '700' }}>{t('tour.stepOf', { n: i + 1, total: STEPS.length })}</Text>
            {!last ? (
              <Pressable accessibilityRole="button" onPress={close} hitSlop={10}>
                <Text style={{ color: colors.muted, fontWeight: '700' }}>{t('tour.skip')}</Text>
              </Pressable>
            ) : null}
          </View>
          <ScrollView style={{ marginVertical: space(4) }} contentContainerStyle={{ alignItems: 'center', gap: space(3) }}>
            {step.art === 'hidden' ? <HiddenAppArt /> : <Text style={{ fontSize: 56 }}>{step.icon}</Text>}
            <Text testID="tour-title" style={{ color: colors.text, fontSize: 22, fontWeight: '800', textAlign: 'center' }}>{t(step.title)}</Text>
            <Text style={{ color: colors.text, fontSize: 16, lineHeight: 24, textAlign: 'center' }}>{t(step.body)}</Text>
          </ScrollView>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: space(4) }}>
            {STEPS.map((_, n) => (
              <View key={n} style={{ width: n === i ? 18 : 8, height: 8, borderRadius: 4, backgroundColor: n === i ? colors.mint : colors.border }} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: space(3) }}>
            {i > 0 ? <Button title={t('tour.back')} variant="ghost" onPress={() => setI(i - 1)} style={{ flex: 1 }} /> : null}
            <Button title={last ? t('tour.finish') : t('tour.next')} onPress={() => (last ? close() : setI(i + 1))} style={{ flex: 2 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** "Step 2 of 3" bar across the sign-up and setup screens. */
export function SetupProgress({ step }: { step: 1 | 2 | 3 }) {
  const t = useT();
  const labels: Key[] = ['setup.stepDetails', 'setup.stepContacts', 'setup.stepCode'];
  return (
    <View accessibilityLabel={t('tour.stepOf', { n: step, total: 3 })} style={{ gap: space(2), marginBottom: space(2) }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {labels.map((_, n) => (
          <View key={n} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: n < step ? colors.mint : colors.border }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {labels.map((l, n) => (
          <Text key={l} style={{ flex: 1, fontSize: 12, fontWeight: '700', color: n + 1 === step ? colors.mint : n + 1 < step ? colors.text : colors.muted }}>
            {n + 1 < step ? '✓ ' : `${n + 1}. `}
            {t(l)}
          </Text>
        ))}
      </View>
    </View>
  );
}
